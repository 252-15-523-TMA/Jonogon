import { z } from "zod";
import { punctuateBilingualTranscript } from "@/lib/bangla-punctuation";
import {
  CLOUDFLARE_CHAT_MODEL,
  getCloudflareChatText,
  getCloudflareCredentials,
  getOpenAICredentials,
  type CloudflareResponse,
} from "@/lib/cloudflare-ai";
import { sanitizePII } from "@/lib/pii-sanitizer";

const PunctuateSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  lang: z.enum(["bn", "en"]).optional().default("bn"),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = PunctuateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid text" }, { status: 400 });
  }

  const clean = sanitizePII(parsed.data.text);
  const heuristicResult = punctuateBilingualTranscript(clean.sanitizedText, parsed.data.lang);

  // If short or already cleanly punctuated, skip network roundtrip for instant UX
  if (clean.sanitizedText.length < 10) {
    return Response.json({ text: heuristicResult, method: "deterministic" });
  }

  const cf = getCloudflareCredentials();
  const oa = getOpenAICredentials();

  const systemPrompt =
    "You are a Bangla and English speech-to-text punctuation and typo fixer. Restore natural punctuation (Bangla dari ।, question mark ?, comma , or English period/question mark) and fix obvious speech recognition mistakes (e.g. split syllables or homophones) in the user's spoken query. Keep the exact language (Bangla stays Bangla, English stays English), preserve every factual word and meaning, do NOT answer the question, and output ONLY the corrected punctuated sentence.";

  try {
    if (cf) {
      const res = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cf.accountId)}/ai/v1/chat/completions`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${cf.apiToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: CLOUDFLARE_CHAT_MODEL,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: clean.sanitizedText },
            ],
            max_tokens: 256,
            temperature: 0.1,
          }),
          signal: AbortSignal.timeout(3000),
          cache: "no-store",
        }
      );
      if (res.ok) {
        const data = (await res.json()) as CloudflareResponse;
        const polished = getCloudflareChatText(data);
        if (polished && polished.length <= clean.sanitizedText.length * 2 + 20) {
          return Response.json({ text: polished, method: "cloudflare-ai" });
        }
      }
    } else if (oa) {
      const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${oa.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: clean.sanitizedText },
          ],
          max_tokens: 256,
          temperature: 0.1,
        }),
        signal: AbortSignal.timeout(3000),
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
        const polished = typeof data.choices?.[0]?.message?.content === "string" ? data.choices[0].message.content.trim() : "";
        if (polished && polished.length <= clean.sanitizedText.length * 2 + 20) {
          return Response.json({ text: polished, method: "openai" });
        }
      }
    }
  } catch {
    // Instant fallback to deterministic Bangla/English punctuator
  }

  return Response.json({ text: heuristicResult, method: "deterministic" });
}
