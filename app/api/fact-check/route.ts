import { z } from "zod";
import {
  CLOUDFLARE_CHAT_MODEL,
  getCloudflareChatText,
  getCloudflareCredentials,
  type CloudflareResponse,
} from "@/lib/cloudflare-ai";
import { VERIFIED_CIVIC_NOTICES } from "@/lib/civic-data";
import { sanitizePII } from "@/lib/pii-sanitizer";
import { recordPiiRedactions } from "@/lib/ttl-cache";

const FactCheckRequestSchema = z.object({
  claim: z.string().trim().min(5).max(1500),
  lang: z.enum(["bn", "en"]).optional().default("bn"),
});

const AiFactCheckOutputSchema = z.object({
  verdict: z.enum(["fake", "verified", "unconfirmed"]),
  confidence: z.number().min(40).max(99),
  explanationBn: z.string().min(5),
  explanationEn: z.string().min(5),
  sourceBn: z.string().min(2),
  sourceEn: z.string().min(2),
});

function heuristicFactCheck(claim: string) {
  const lower = claim.toLowerCase();

  // Check against verified official notices first
  const matchedNotice = VERIFIED_CIVIC_NOTICES.find((notice) =>
    notice.keywords.some((kw) => lower.includes(kw)) &&
    (lower.includes("2.5%") || lower.includes("a-challan") || lower.includes("mrt") || lower.includes("bdris"))
  );

  if (matchedNotice) {
    return {
      verdict: "verified" as const,
      confidence: 92,
      explanationBn: `সরকারি তথ্যের সঙ্গে সামঞ্জস্যপূর্ণ: ${matchedNotice.summaryBn}`,
      explanationEn: `Consistent with official notice: ${matchedNotice.summaryEn}`,
      sourceBn: matchedNotice.sourceNameBn,
      sourceEn: matchedNotice.sourceNameEn,
      sourceUrl: matchedNotice.sourceUrl,
      engine: "official-gazette-index",
    };
  }

  const fakeSignals = [
    "ছুটি ঘোষণা", "bank holiday", "লটারি", "lottery", "বিনামূল্যে টাকা", "free money",
    "ভাতা দিচ্ছে", "bikash bonus", "নগদ বোনাস", "জরুরি শেয়ার", "share now", "বিনা পরীক্ষায়",
  ];
  const hasFakeSignal = fakeSignals.some((sig) => lower.includes(sig));

  if (hasFakeSignal) {
    return {
      verdict: "fake" as const,
      confidence: 91,
      explanationBn: "এই দাবিতে প্রচলিত গুজব বা প্রতারণামূলক প্রচারের লক্ষণ পাওয়া গেছে। কোনো সরকারি প্রজ্ঞাপন ছাড়া সামাজিক মাধ্যমের তথ্যে বিশ্বাস বা ব্যক্তিগত তথ্য শেয়ার করবেন না।",
      explanationEn: "This claim matches known misinformation or scam patterns. Do not trust unverified viral posts or share personal data without an official .gov.bd circular.",
      sourceBn: "তথ্য অধিদপ্তর (PID) ও সরকারি গেজেট যাচাই নীতি",
      sourceEn: "Press Information Department (PID) & Official Gazette Policy",
      sourceUrl: "https://pressinform.gov.bd/",
      engine: "heuristic-rule-engine",
    };
  }

  return {
    verdict: "unconfirmed" as const,
    confidence: 65,
    explanationBn: "তাৎক্ষণিক সরকারি গেজেট তালিকায় এই নির্দিষ্ট ঘোষণার প্রমাণ মেলেনি। অনুগ্রহ করে সংশ্লিষ্ট মন্ত্রণালয়ের .gov.bd ওয়েবসাইট বা ৩৩৩ হেল্পলাইনে যাচাই করুন।",
    explanationEn: "No matching circular was found in the curated gazette index. Please verify directly on the responsible ministry's .gov.bd portal or call 333.",
    sourceBn: "বাংলাদেশ জাতীয় তথ্য বাতায়ন",
    sourceEn: "Bangladesh National Portal",
    sourceUrl: "https://bangladesh.gov.bd/",
    engine: "heuristic-rule-engine",
  };
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = FactCheckRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Claim must be between 5 and 1500 characters." }, { status: 400 });
  }

  const clean = sanitizePII(parsed.data.claim);
  if (clean.redactionCount > 0) recordPiiRedactions(clean.redactionCount);

  const credentials = getCloudflareCredentials();
  if (!credentials) {
    return Response.json({
      checked: true,
      piiRedacted: clean.redactionCount,
      ...heuristicFactCheck(clean.sanitizedText),
    });
  }

  try {
    const noticeContext = VERIFIED_CIVIC_NOTICES.map(
      (n) => `- ${n.titleEn} (${n.sourceNameEn}: ${n.sourceUrl}): ${n.summaryEn}`
    ).join("\n");

    const prompt = `Evaluate this Bangladesh public/government claim for misinformation risk. Return ONLY valid JSON matching:
{"verdict":"fake"|"verified"|"unconfirmed","confidence":40-99,"explanationBn":"...","explanationEn":"...","sourceBn":"...","sourceEn":"..."}

Official reference facts:
${noticeContext}

Claim to evaluate: "${clean.sanitizedText}"
Rules: Mark "verified" ONLY if it clearly aligns with well-known official Bangladesh government procedures or the references above. Mark "fake" if it promises free cash/lottery/unverified closures/unofficial fees. Otherwise mark "unconfirmed" and advise checking .gov.bd.`;

    const upstream = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(credentials.accountId)}/ai/v1/chat/completions`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${credentials.apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: CLOUDFLARE_CHAT_MODEL,
          messages: [
            { role: "system", content: "You are a strict JSON-only civic fact-checking evaluator for Bangladesh. Output raw JSON only, no markdown fences." },
            { role: "user", content: prompt },
          ],
          max_tokens: 450,
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      }
    );

    if (upstream.ok) {
      const cfResp = (await upstream.json()) as CloudflareResponse;
      const rawText = getCloudflareChatText(cfResp).replace(/^```json\s*|\s*```$/g, "").trim();
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const candidate = JSON.parse(jsonMatch[0]) as unknown;
        const validated = AiFactCheckOutputSchema.safeParse(candidate);
        if (validated.success) {
          return Response.json({
            checked: true,
            piiRedacted: clean.redactionCount,
            ...validated.data,
            sourceUrl: "https://bangladesh.gov.bd/",
            engine: "gemma-4-structured-json",
          });
        }
      }
    }
  } catch {
    // Fall back cleanly to deterministic rule engine
  }

  return Response.json({
    checked: true,
    piiRedacted: clean.redactionCount,
    ...heuristicFactCheck(clean.sanitizedText),
  });
}
