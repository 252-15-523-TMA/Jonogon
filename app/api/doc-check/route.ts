import { z } from "zod";
import {
  CLOUDFLARE_CHAT_MODEL,
  getCloudflareChatText,
  getCloudflareCredentials,
  type CloudflareResponse,
} from "@/lib/cloudflare-ai";
import { sanitizePII } from "@/lib/pii-sanitizer";
import { recordPiiRedactions } from "@/lib/ttl-cache";

const DocCheckSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  fileType: z.string().trim().max(120),
  fileSizeBytes: z.number().int().min(1).max(15_000_000),
  targetService: z.enum(["passport", "nid", "birth", "driving", "land", "general"]).default("general"),
  imageMetrics: z
    .object({
      width: z.number().int().min(1),
      height: z.number().int().min(1),
      sharpnessScore: z.number().min(0).max(100),
      brightnessScore: z.number().min(0).max(100),
    })
    .optional(),
  pdfMetrics: z
    .object({
      validHeader: z.boolean(),
      estimatedPages: z.number().int().min(0),
      hasExtractableText: z.boolean(),
    })
    .optional(),
  tabularMetrics: z
    .object({
      format: z.string(),
      rowCount: z.number().int().min(0),
      columns: z.array(z.string()),
      emptyCells: z.number().int().min(0),
      warnings: z.array(z.string()),
    })
    .optional(),
  extractedTextPreview: z.string().max(4000).optional(),
});

const SERVICE_CHECKLISTS: Record<string, { bn: string; en: string }> = {
  passport: {
    bn: "ই-পাসপোর্টের জন্য মূল NID বা ইংরেজি জন্মসনদ, পুরোনো পাসপোর্ট (রি-ইস্যুর ক্ষেত্রে) এবং অনুমোদিত ফি জমার চালান/রসিদ থাকতে হবে।",
    en: "e-Passport requires matching NID or English Birth Certificate, previous passport (for re-issue), and verified payment receipt.",
  },
  nid: {
    bn: "NID সংশোধনের জন্য মূল জন্মসনদ, শিক্ষাগত সনদ (SSC/সমমান) বা বিবাহ/নাগরিকত্ব সনদের স্পষ্ট স্ক্যান যুক্ত করুন।",
    en: "NID correction requires clear scans of Birth Certificate, academic certificate (SSC or equivalent), or supporting registry proof.",
  },
  birth: {
    bn: "BDRIS জন্মনিবন্ধনের জন্য ইপিআই টিকা কার্ড/হাসপাতালের স্লিপ ও পিতা-মাতার ডিজিটাল NID কপি প্রয়োজন।",
    en: "BDRIS birth registration requires hospital discharge/EPI vaccination record and parents' digital NID details.",
  },
  driving: {
    bn: "BRTA ড্রাইভিং লাইসেন্সের জন্য সদ্য তোলা ছবি, রেজিস্টার্ড চিকিৎসকের মেডিকেল সনদ, NID ও শিক্ষাগত ন্যূনতম যোগ্যতার প্রমাণ লাগবে।",
    en: "BRTA driving licence requires recent passport photo, registered doctor medical certificate, NID, and minimum academic proof.",
  },
  land: {
    bn: "ই-নামজারির জন্য সর্বশেষ খতিয়ান/পর্চা, মূল দলিল ও ভায়া দলিল, ভূমি উন্নয়ন কর পরিশোধের দাখিলা এবং আবেদনকারীর NID কপি প্রয়োজন।",
    en: "Land e-Mutation requires latest Khatian/Porcha, registered deed & via-deed, latest land tax receipt (Dakhila), and applicant NID.",
  },
  general: {
    bn: "সরকারি পোর্টালে জমার আগে নথির চার কোণা স্পষ্ট, জলছাপ/সিল পাঠযোগ্য এবং সব নাম ও জন্মতারিখের বানান একই আছে কি না মিলিয়ে নিন।",
    en: "Ensure all 4 document corners are visible, official seals are legible, and names/dates match identically across all records.",
  },
};

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = DocCheckSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid document inspection metadata" }, { status: 400 });
  }

  const data = parsed.data;
  const textClean = data.extractedTextPreview ? sanitizePII(data.extractedTextPreview) : { sanitizedText: "", redactionCount: 0, detectedTypes: [] };
  if (textClean.redactionCount > 0) recordPiiRedactions(textClean.redactionCount);

  let clarityScore = 88;
  let clarityLabelBn = "উচ্চ স্পষ্টতা";
  let clarityLabelEn = "High Clarity";
  const findingsBn: string[] = [];
  const findingsEn: string[] = [];

  if (data.imageMetrics) {
    const { width, height, sharpnessScore, brightnessScore } = data.imageMetrics;
    clarityScore = Math.round(sharpnessScore * 0.7 + (brightnessScore > 25 && brightnessScore < 90 ? 30 : 15));
    if (width < 600 || height < 400) {
      clarityScore = Math.min(clarityScore, 58);
      findingsBn.push(`ছবির রেজোলিউশন কম (${width}x${height}px) — অন্তত ৮০০x৬০০ পিক্সেলে স্পষ্ট ছবি তুলুন।`);
      findingsEn.push(`Low image resolution (${width}x${height}px) — re-capture at 800x600px or higher.`);
    }
    if (sharpnessScore < 42) {
      clarityScore = Math.min(clarityScore, 52);
      findingsBn.push("ছবিতে ঝাপসা ভাব (Motion/Focus Blur) শনাক্ত হয়েছে; লেখা পড়া কঠিন হতে পারে।");
      findingsEn.push("Focus/motion blur detected; text and official seals may fail portal OCR.");
    }
    if (brightnessScore < 25) {
      findingsBn.push("ছবিটি অতিরিক্ত অন্ধকার; উজ্জ্বল আলোতে আবার স্ক্যান করুন।");
      findingsEn.push("Image appears underexposed/dark; re-scan in bright even lighting.");
    }
  } else if (data.pdfMetrics) {
    if (!data.pdfMetrics.validHeader) {
      clarityScore = 25;
      findingsBn.push("ফাইলটি বৈধ PDF হেডার (%PDF) বহন করছে না; ফাইলটি ক্ষতিগ্রস্ত হতে পারে।");
      findingsEn.push("Invalid PDF magic header (%PDF missing); file may be corrupted or renamed.");
    } else {
      clarityScore = data.pdfMetrics.hasExtractableText ? 94 : 78;
      findingsBn.push(`বৈধ PDF শনাক্ত হয়েছে (${data.pdfMetrics.estimatedPages} পৃষ্ঠা)।`);
      findingsEn.push(`Valid PDF header verified (${data.pdfMetrics.estimatedPages} page(s) detected).`);
      if (!data.pdfMetrics.hasExtractableText) {
        findingsBn.push("PDF-টি ইমেজ-স্ক্যান ফরম্যাটে আছে (সরাসরি টেক্সট লেয়ার নেই); পোর্টালের সাইজ সীমা (<2MB) যাচাই করুন।");
        findingsEn.push("PDF appears to be rasterized scan-only (no embedded text layer); ensure scan sharpness and file size compliance.");
      }
    }
  } else if (data.tabularMetrics) {
    const tm = data.tabularMetrics;
    clarityScore = tm.warnings.length > 0 ? 74 : 96;
    findingsBn.push(`${tm.format} ডেটাসেটে ${tm.rowCount}টি সারি ও ${tm.columns.length}টি কলাম পাওয়া গেছে।`);
    findingsEn.push(`Parsed ${tm.format} dataset with ${tm.rowCount} rows and ${tm.columns.length} columns.`);
    if (tm.emptyCells > 0) {
      findingsBn.push(`${tm.emptyCells}টি ফাঁকা ঘর (empty cells) পাওয়া গেছে।`);
      findingsEn.push(`Detected ${tm.emptyCells} empty cells that may cause bulk import rejection.`);
    }
    for (const w of tm.warnings) findingsEn.push(w);
  }

  if (data.fileSizeBytes > 2_000_000) {
    findingsBn.push("সতর্কতা: ফাইলের আকার ২ মেগাবাইটের বেশি — অনেক সরকারি পোর্টালে (যেমন NID/BRTA) সর্বোচ্চ ১-২ মেগাবাইট সীমা থাকে।");
    findingsEn.push("Notice: File exceeds 2 MB — many Bangladesh portals enforce a 1–2 MB upload ceiling.");
  }

  if (textClean.redactionCount > 0) {
    findingsBn.push(`গোপনীয়তা সুরক্ষা: ফাইলের মধ্যে ${textClean.redactionCount}টি সংবেদনশীল নম্বর/তথ্য শনাক্ত ও মাস্ক করা হয়েছে।`);
    findingsEn.push(`Privacy Guard: Detected and masked ${textClean.redactionCount} sensitive personal identifier(s) locally before audit.`);
  }

  if (clarityScore < 60) {
    clarityLabelBn = "অস্পষ্ট / সংশোধন প্রয়োজন";
    clarityLabelEn = "Low Clarity / Re-scan Needed";
  } else if (clarityScore < 82) {
    clarityLabelBn = "মাঝারি মান";
    clarityLabelEn = "Moderate Quality";
  }

  let aiAdviceBn: string | null = null;
  let aiAdviceEn: string | null = null;

  const credentials = getCloudflareCredentials();
  if (credentials && textClean.sanitizedText.trim().length > 20) {
    try {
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
              {
                role: "system",
                content:
                  "You review redacted non-PII document snippets for Bangladesh government portal readiness. Give 2 short sentences of constructive readiness advice.",
              },
              {
                role: "user",
                content: `Target service: ${data.targetService}. File: ${data.fileName}. Redacted preview: ${textClean.sanitizedText.slice(0, 900)}`,
              },
            ],
            max_tokens: 180,
            temperature: 0.3,
          }),
          signal: AbortSignal.timeout(8000),
          cache: "no-store",
        }
      );
      if (upstream.ok) {
        const cfResp = (await upstream.json()) as CloudflareResponse;
        const text = getCloudflareChatText(cfResp);
        if (text) {
          aiAdviceEn = text;
          aiAdviceBn = text;
        }
      }
    } catch {
      // Optional AI enrichment failed gracefully
    }
  }

  const checklist = SERVICE_CHECKLISTS[data.targetService] ?? SERVICE_CHECKLISTS.general;

  return Response.json({
    status: "completed",
    clarityScore,
    clarityLabelBn,
    clarityLabelEn,
    isReady: clarityScore >= 70 && (data.pdfMetrics ? data.pdfMetrics.validHeader : true),
    piiDetectedCount: textClean.redactionCount,
    findingsBn: findingsBn.length ? findingsBn : ["প্রাথমিক কারিগরি পরীক্ষায় বড় কোনো ত্রুটি পাওয়া যায়নি।"],
    findingsEn: findingsEn.length ? findingsEn : ["No structural or readability defects detected in automated check."],
    checklistBn: checklist.bn,
    checklistEn: checklist.en,
    aiAdviceBn,
    aiAdviceEn,
  });
}
