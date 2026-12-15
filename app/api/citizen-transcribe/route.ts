import { connection } from "next/server";
import { punctuateBilingualTranscript } from "@/lib/bangla-punctuation";
import {
  CLOUDFLARE_TRANSCRIPTION_FALLBACK_MODEL,
  CLOUDFLARE_TRANSCRIPTION_MODEL,
  getCloudflareCredentials,
  getCloudflareFailure,
  getCloudflareTranscriptionText,
  getOpenAICredentials,
  type CloudflareResponse,
} from "@/lib/cloudflare-ai";

const rateWindowMs = 10 * 60_000;
const requestsPerWindow = 18;
// Keep uploads comfortably below the Vercel Functions request-body ceiling.
const maxAudioBytes = 4_000_000;
const rateLimits = new Map<string, { startedAt: number; count: number }>();

function json(data: Record<string, unknown>, status = 200, extraHeaders: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", ...extraHeaders } });
}

function isAllowedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function consumeRateLimit(request: Request) {
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const current = rateLimits.get(address);
  if (!current || now - current.startedAt >= rateWindowMs) {
    if (rateLimits.size > 1000) {
      for (const [key, value] of rateLimits) if (now - value.startedAt >= rateWindowMs) rateLimits.delete(key);
    }
    rateLimits.set(address, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= requestsPerWindow) return false;
  current.count += 1;
  return true;
}

export async function GET() {
  await connection();
  const cf = Boolean(getCloudflareCredentials());
  const openai = Boolean(getOpenAICredentials());
  return json({
    available: cf || openai,
    provider: cf ? "cloudflare" : openai ? "openai" : "none",
  });
}

async function transcribeWithCloudflare(
  credentials: { accountId: string; apiToken: string },
  audioBytes: ArrayBuffer,
  mimeType: string,
  languageHint?: "bn" | "en"
) {
  const base64Audio = Buffer.from(audioBytes).toString("base64");
  const turboPayload: Record<string, unknown> = {
    audio: base64Audio,
    vad_filter: true,
    initial_prompt:
      "বাংলা এবং ইংরেজি ভাষায় স্বাভাবিক বিরামচিহ্ন (।, ?, ,) সহ লিখুন। উদাহরণ: আমার এনআইডি কার্ড হারিয়ে গেছে, এখন আমি কী করব? How do I apply for an e-Passport?",
    ...(languageHint ? { language: languageHint } : {}),
  };

  const turboRes = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(credentials.accountId)}/ai/run/${CLOUDFLARE_TRANSCRIPTION_MODEL}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credentials.apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(turboPayload),
      signal: AbortSignal.timeout(45_000),
      cache: "no-store",
    }
  );

  const turboJson = (await turboRes.json().catch(() => ({}))) as CloudflareResponse;
  if (turboRes.ok) {
    const text = getCloudflareTranscriptionText(turboJson);
    if (text) return { ok: true as const, text };
  }

  // Fallback to classic @cf/openai/whisper binary endpoint if turbo failed or returned empty
  const fallbackRes = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(credentials.accountId)}/ai/run/${CLOUDFLARE_TRANSCRIPTION_FALLBACK_MODEL}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${credentials.apiToken}`, "Content-Type": mimeType },
      body: audioBytes,
      signal: AbortSignal.timeout(45_000),
      cache: "no-store",
    }
  );

  const fallbackJson = (await fallbackRes.json().catch(() => ({}))) as CloudflareResponse;
  if (!fallbackRes.ok) {
    const failure = getCloudflareFailure(
      turboRes.ok ? fallbackRes.status : turboRes.status,
      turboRes.ok ? fallbackJson : turboJson,
      fallbackRes.headers.get("retry-after") ?? turboRes.headers.get("retry-after")
    );
    return { ok: false as const, code: failure.code, status: failure.status, retryAfter: failure.retryAfter };
  }

  const text = getCloudflareTranscriptionText(fallbackJson);
  if (!text) return { ok: false as const, code: "empty_transcription", status: 422 };
  return { ok: true as const, text };
}

async function transcribeWithOpenAI(
  apiKey: string,
  upload: File,
  languageHint?: "bn" | "en"
) {
  const upstreamForm = new FormData();
  upstreamForm.append("file", upload, upload.name || "speech.wav");
  upstreamForm.append("model", "whisper-1");
  upstreamForm.append(
    "prompt",
    "বাংলা এবং ইংরেজি ভাষায় স্বাভাবিক বিরামচিহ্ন (।, ?, ,) সহ লিখুন। আমার এনআইডি কার্ড হারিয়ে গেছে, এখন আমি কী করব? How do I apply for an e-Passport?"
  );
  if (languageHint) upstreamForm.append("language", languageHint);

  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: upstreamForm,
    signal: AbortSignal.timeout(45_000),
    cache: "no-store",
  });

  if (!res.ok) {
    if (res.status === 401) return { ok: false as const, code: "provider_key_invalid", status: 503 };
    if (res.status === 429) return { ok: false as const, code: "provider_rate_limited", status: 429 };
    return { ok: false as const, code: "provider_unavailable", status: 502 };
  }

  const payload = (await res.json().catch(() => ({}))) as { text?: unknown };
  const text = typeof payload.text === "string" ? payload.text.trim() : "";
  if (!text) return { ok: false as const, code: "empty_transcription", status: 422 };
  return { ok: true as const, text };
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return json({ code: "invalid_origin" }, 403);
  if (Number(request.headers.get("content-length") || 0) > maxAudioBytes + 100_000) return json({ code: "audio_too_large" }, 413);

  const cfCredentials = getCloudflareCredentials();
  const openaiCredentials = getOpenAICredentials();
  if (!cfCredentials && !openaiCredentials) return json({ code: "not_configured" }, 503);
  if (!consumeRateLimit(request)) return json({ code: "rate_limited" }, 429, { "Retry-After": "600" });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ code: "invalid_audio" }, 400);
  }

  const upload = form.get("file");
  if (!(upload instanceof File) || upload.size === 0) return json({ code: "invalid_audio" }, 400);
  if (upload.size > maxAudioBytes) return json({ code: "audio_too_large" }, 413);

  const rawLang = form.get("language");
  const languageHint = rawLang === "bn" || rawLang === "en" ? rawLang : undefined;

  const originalMimeType = (upload.type || "audio/wav").split(";")[0].toLowerCase();
  const mimeType = originalMimeType === "audio/x-wav" ? "audio/wav" : originalMimeType;
  const supportedMimeTypes = new Set([
    "audio/mp4", "audio/m4a", "audio/webm", "audio/ogg", "audio/wav",
    "audio/mpeg", "audio/mp3", "audio/flac", "audio/aac", "audio/aiff",
  ]);
  if (!supportedMimeTypes.has(mimeType)) return json({ code: "unsupported_audio" }, 415);

  try {
    if (cfCredentials) {
      const bytes = await upload.arrayBuffer();
      const cfResult = await transcribeWithCloudflare(cfCredentials, bytes, mimeType, languageHint);
      if (cfResult.ok) {
        return json({ text: punctuateBilingualTranscript(cfResult.text, languageHint), provider: "cloudflare" });
      }
      if (!openaiCredentials) {
        console.warn("[citizen-transcribe] Cloudflare Workers AI request failed", { code: cfResult.code });
        return json({ code: cfResult.code }, cfResult.status, cfResult.retryAfter ? { "Retry-After": cfResult.retryAfter } : {});
      }
    }

    if (openaiCredentials) {
      const oaResult = await transcribeWithOpenAI(openaiCredentials.apiKey, upload, languageHint);
      if (oaResult.ok) {
        return json({ text: punctuateBilingualTranscript(oaResult.text, languageHint), provider: "openai" });
      }
      console.warn("[citizen-transcribe] OpenAI Whisper request failed", { code: oaResult.code });
      return json({ code: oaResult.code }, oaResult.status);
    }

    return json({ code: "not_configured" }, 503);
  } catch {
    return json({ code: "provider_unavailable" }, 502);
  }
}
