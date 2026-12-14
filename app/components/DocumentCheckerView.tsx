"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileCheck, FileText, LoaderCircle, ShieldCheck, Upload } from "lucide-react";
import { parseStructuredText, type ParsedStructuredData } from "@/lib/formats";
import { sanitizePII } from "@/lib/pii-sanitizer";

type ImageMetrics = {
  width: number;
  height: number;
  sharpnessScore: number;
  brightnessScore: number;
};

type PdfMetrics = {
  validHeader: boolean;
  estimatedPages: number;
  hasExtractableText: boolean;
};

type DocCheckResponse = {
  status: "completed";
  clarityScore: number;
  clarityLabelBn: string;
  clarityLabelEn: string;
  isReady: boolean;
  piiDetectedCount: number;
  findingsBn: string[];
  findingsEn: string[];
  checklistBn: string;
  checklistEn: string;
  aiAdviceBn: string | null;
  aiAdviceEn: string | null;
};

async function analyzeImageFile(file: File): Promise<ImageMetrics> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image decode failed"));
      el.src = url;
    });

    const sampleW = Math.min(320, img.naturalWidth || 320);
    const sampleH = Math.min(240, img.naturalHeight || 240);
    const canvas = document.createElement("canvas");
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { width: img.naturalWidth, height: img.naturalHeight, sharpnessScore: 75, brightnessScore: 60 };
    }
    ctx.drawImage(img, 0, 0, sampleW, sampleH);
    const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

    const gray = new Float32Array(sampleW * sampleH);
    let luminanceSum = 0;
    for (let i = 0; i < sampleW * sampleH; i++) {
      const idx = i * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      gray[i] = lum;
      luminanceSum += lum;
    }

    // 4-neighbor Laplacian variance for sharpness/blur detection
    let lapSum = 0;
    let lapSqSum = 0;
    let count = 0;
    for (let y = 1; y < sampleH - 1; y++) {
      for (let x = 1; x < sampleW - 1; x++) {
        const c = y * sampleW + x;
        const lap = gray[c - sampleW] + gray[c + sampleW] + gray[c - 1] + gray[c + 1] - 4 * gray[c];
        lapSum += lap;
        lapSqSum += lap * lap;
        count += 1;
      }
    }
    const meanLap = count > 0 ? lapSum / count : 0;
    const variance = count > 0 ? lapSqSum / count - meanLap * meanLap : 0;

    const sharpnessScore = Math.min(100, Math.max(10, Math.round(Math.sqrt(Math.max(0, variance)) * 2.2)));
    const brightnessScore = Math.min(100, Math.max(0, Math.round((luminanceSum / (sampleW * sampleH) / 255) * 100)));

    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      sharpnessScore,
      brightnessScore,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function analyzePdfFile(file: File): Promise<{ pdfMetrics: PdfMetrics; previewText: string }> {
  const buffer = await file.slice(0, 512_000).arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder("latin1");
  const raw = decoder.decode(bytes);
  const validHeader = raw.startsWith("%PDF-");
  const pageMatches = raw.match(/\/Type\s*\/Page\b/g);
  const estimatedPages = Math.max(1, pageMatches?.length ?? 1);
  const hasExtractableText = /\bBT\b[\s\S]{1,400}\b(Tj|TJ)\b/.test(raw);

  // Extract readable literal text strings inside parentheses (if unencrypted)
  const literals = Array.from(raw.matchAll(/\(([\x20-\x7E]{3,80})\)\s*Tj/g))
    .map((m) => m[1])
    .slice(0, 25)
    .join(" ");

  return {
    pdfMetrics: { validHeader, estimatedPages, hasExtractableText },
    previewText: literals.slice(0, 1200),
  };
}

export default function DocumentCheckerView({ lang }: { lang: "bn" | "en" }) {
  const t = (bn: string, en: string) => (lang === "bn" ? bn : en);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetService, setTargetService] = useState<"passport" | "nid" | "birth" | "driving" | "land" | "general">("passport");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [imageMetrics, setImageMetrics] = useState<ImageMetrics | null>(null);
  const [pdfMetrics, setPdfMetrics] = useState<PdfMetrics | null>(null);
  const [tabularMetrics, setTabularMetrics] = useState<ParsedStructuredData | null>(null);
  const [localPiiCount, setLocalPiiCount] = useState(0);
  const [result, setResult] = useState<DocCheckResponse | null>(null);

  const handleFilePicked = async (file?: File) => {
    setError("");
    setResult(null);
    setImageMetrics(null);
    setPdfMetrics(null);
    setTabularMetrics(null);
    setLocalPiiCount(0);

    if (!file) return;
    if (file.size > 10_000_000) {
      setError(t("ফাইলের আকার ১০ মেগাবাইটের কম হতে হবে।", "File size must be under 10 MB."));
      return;
    }
    setSelectedFile(file);
  };

  const runInspection = async () => {
    if (!selectedFile) return;
    setIsAnalyzing(true);
    setError("");
    setResult(null);

    try {
      let imgM: ImageMetrics | undefined;
      let pdfM: PdfMetrics | undefined;
      let tabM: ParsedStructuredData | undefined;
      let previewText = "";

      const lower = selectedFile.name.toLowerCase();
      if (selectedFile.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(lower)) {
        imgM = await analyzeImageFile(selectedFile);
        setImageMetrics(imgM);
      } else if (selectedFile.type === "application/pdf" || lower.endsWith(".pdf")) {
        const pdf = await analyzePdfFile(selectedFile);
        pdfM = pdf.pdfMetrics;
        previewText = pdf.previewText;
        setPdfMetrics(pdfM);
      } else {
        const text = (await selectedFile.slice(0, 300_000).text()).slice(0, 200_000);
        tabM = parseStructuredText(selectedFile.name, text);
        setTabularMetrics(tabM);
        previewText = text.slice(0, 2500);
      }

      const sanitized = previewText ? sanitizePII(previewText) : { sanitizedText: "", redactionCount: 0 };
      setLocalPiiCount(sanitized.redactionCount);

      const response = await fetch("/api/doc-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: selectedFile.name,
          fileType: selectedFile.type || "application/octet-stream",
          fileSizeBytes: selectedFile.size,
          targetService,
          imageMetrics: imgM,
          pdfMetrics: pdfM,
          tabularMetrics: tabM
            ? {
                format: tabM.format,
                rowCount: tabM.rowCount,
                columns: tabM.columns,
                emptyCells: tabM.emptyCells,
                warnings: tabM.warnings,
              }
            : undefined,
          extractedTextPreview: sanitized.sanitizedText.slice(0, 1500),
        }),
      });

      const payload = (await response.json()) as DocCheckResponse & { error?: string };
      if (!response.ok) {
        setError(payload.error || t("নথি যাচাই করা যায়নি।", "Could not complete document inspection."));
        return;
      }
      setResult(payload);
    } catch {
      setError(t("ফাইল বিশ্লেষণের সময় একটি সমস্যা হয়েছে।", "An error occurred while reading the file."));
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto rounded-2xl p-5 sm:p-6 border shadow-sm space-y-5" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}>
      <div className="flex items-start gap-3">
        <span className="p-2.5 rounded-xl shrink-0" style={{ backgroundColor: "var(--primary-green-light)", color: "var(--primary-green)" }}>
          <FileCheck className="w-6 h-6" />
        </span>
        <div>
          <h3 className="text-base sm:text-lg font-bold" style={{ color: "var(--text-main)" }}>
            {t("ডকুমেন্ট স্পষ্টতা, ফরম্যাট ও প্রি-সাবমিশন পরীক্ষক", "Real Document Quality, Format & Readiness Checker")}
          </h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
            {t(
              "ছবির ঝাপসা ভাব (Laplacian Blur), উজ্জ্বলতা, PDF হেডার এবং CSV/JSON/YAML/XML ফরম্যাট ও গোপনীয়তা স্থানীয়ভাবে পরীক্ষা করুন।",
              "Inspect image blur & resolution via Canvas, validate PDF headers/pages, parse CSV/JSON/YAML/XML bulk files, and scrub PII locally."
            )}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-main)" }}>
            {t("কোন সেবার জন্য নথি?", "Target Government Service")}
          </label>
          <select
            value={targetService}
            onChange={(e) => setTargetService(e.target.value as typeof targetService)}
            className="w-full px-3 py-2 rounded-xl border text-xs font-semibold outline-none"
            style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-main)" }}
          >
            <option value="passport">{t("ই-পাসপোর্ট (e-Passport)", "e-Passport")}</option>
            <option value="nid">{t("জাতীয় পরিচয়পত্র (NID)", "National ID (NID)")}</option>
            <option value="birth">{t("জন্মনিবন্ধন (BDRIS)", "Birth Registration (BDRIS)")}</option>
            <option value="driving">{t("ড্রাইভিং লাইসেন্স (BRTA)", "Driving Licence (BRTA)")}</option>
            <option value="land">{t("ভূমি নামজারি / খতিয়ান", "Land e-Mutation / Khatian")}</option>
            <option value="general">{t("সাধারণ সরকারি নথি / ডেটা ফাইল", "General Document / Bulk Data")}</option>
          </select>
        </div>

        <div className="p-2.5 rounded-xl border text-[11px] flex items-center gap-2" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
          <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: "var(--primary-green)" }} />
          <span>
            {t(
              "আসল ফাইল ব্রাউজারেই বিশ্লেষণ হয়; ব্যক্তিগত নম্বর স্বয়ংক্রিয়ভাবে মাস্ক করা হয়।",
              "Raw files stay in your browser; PII identifiers are auto-masked locally."
            )}
          </span>
        </div>
      </div>

      {/* Real File Picker */}
      <div
        onClick={() => fileInputRef.current?.click()}
        className="border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition hover:opacity-85"
        style={{ borderColor: selectedFile ? "var(--primary-green)" : "var(--border-color)", backgroundColor: "var(--background)" }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,application/pdf,.csv,.tsv,.json,.jsonl,.yaml,.yml,.xml,.md,.txt"
          className="sr-only"
          onChange={(e) => void handleFilePicked(e.target.files?.[0])}
        />
        {selectedFile ? (
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-bold" style={{ color: "var(--primary-green)" }}>
              <FileText className="w-4 h-4" />
              <span>{selectedFile.name}</span>
            </div>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {(selectedFile.size / 1024).toFixed(1)} KB · {selectedFile.type || "structured/text"} · {t("পরিবর্তন করতে ক্লিক করুন", "Click to change file")}
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            <Upload className="w-6 h-6 mx-auto" style={{ color: "var(--primary-green)" }} />
            <p className="text-xs font-bold" style={{ color: "var(--text-main)" }}>
              {t("ফাইল বেছে নিতে ক্লিক করুন", "Click to select a real document or data file")}
            </p>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              JPG, PNG, WebP, PDF, CSV, JSON, JSONL, YAML, XML, Markdown ({t("সর্বোচ্চ ১০ মেগাবাইট", "Max 10MB")})
            </p>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl border text-xs text-red-700 bg-red-50 dark:bg-red-950/60 dark:text-red-200 dark:border-red-800">
          {error}
        </div>
      )}

      <button
        type="button"
        disabled={!selectedFile || isAnalyzing}
        onClick={() => void runInspection()}
        className="w-full py-2.5 rounded-xl text-xs font-bold text-white shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
        style={{ backgroundColor: "var(--primary-green)" }}
      >
        {isAnalyzing ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <FileCheck className="w-4 h-4" />}
        <span>{isAnalyzing ? t("নথি বিশ্লেষণ চলছে...", "Inspecting document...") : t("নথি পরীক্ষা চালান", "Run Real Document Inspection")}</span>
      </button>

      {/* Telemetry Metrics Preview */}
      {(imageMetrics || pdfMetrics || tabularMetrics) && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          {imageMetrics && (
            <>
              <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{t("রেজোলিউশন", "Resolution")}</div>
                <div className="font-bold">{imageMetrics.width}×{imageMetrics.height}</div>
              </div>
              <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{t("স্পষ্টতা (Blur)", "Sharpness")}</div>
                <div className="font-bold">{imageMetrics.sharpnessScore}/100</div>
              </div>
              <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{t("উজ্জ্বলতা", "Brightness")}</div>
                <div className="font-bold">{imageMetrics.brightnessScore}%</div>
              </div>
            </>
          )}
          {pdfMetrics && (
            <>
              <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>PDF Header</div>
                <div className="font-bold">{pdfMetrics.validHeader ? "Valid %PDF" : "Invalid"}</div>
              </div>
              <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{t("পৃষ্ঠা", "Pages")}</div>
                <div className="font-bold">{pdfMetrics.estimatedPages}</div>
              </div>
              <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{t("টেক্সট লেয়ার", "Text Layer")}</div>
                <div className="font-bold">{pdfMetrics.hasExtractableText ? t("পাওয়া গেছে", "Present") : t("স্ক্যান ইমেজ", "Scan-only")}</div>
              </div>
            </>
          )}
          {tabularMetrics && (
            <>
              <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{t("ফরম্যাট", "Format")}</div>
                <div className="font-bold">{tabularMetrics.format}</div>
              </div>
              <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{t("সারি / রেকর্ড", "Rows")}</div>
                <div className="font-bold">{tabularMetrics.rowCount}</div>
              </div>
              <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{t("কলাম", "Columns")}</div>
                <div className="font-bold">{tabularMetrics.columns.length}</div>
              </div>
            </>
          )}
          <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
            <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{t("PII মাস্কিং", "PII Masked")}</div>
            <div className="font-bold" style={{ color: localPiiCount > 0 ? "var(--alert-red)" : "var(--primary-green)" }}>
              {localPiiCount}
            </div>
          </div>
        </div>
      )}

      {/* Full Inspection Output */}
      {result && (
        <div className="p-4 rounded-xl border space-y-3 text-xs" style={{ backgroundColor: "var(--background)", borderColor: result.isReady ? "var(--primary-green)" : "var(--alert-red)" }}>
          <div className="flex items-center justify-between font-bold">
            <span className="inline-flex items-center gap-1.5" style={{ color: result.isReady ? "var(--primary-green)" : "var(--alert-red)" }}>
              {result.isReady ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              {t("প্রস্তুতি স্কোর:", "Readiness Score:")} {result.clarityScore}/100 ({t(result.clarityLabelBn, result.clarityLabelEn)})
            </span>
          </div>

          <ul className="list-disc pl-4 space-y-1" style={{ color: "var(--text-main)" }}>
            {(lang === "bn" ? result.findingsBn : result.findingsEn).map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>

          <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}>
            <div className="font-bold mb-1" style={{ color: "var(--primary-green)" }}>
              {t("সংশ্লিষ্ট সরকারি চেকলিস্ট:", "Service Submission Checklist:")}
            </div>
            <p style={{ color: "var(--text-muted)" }}>{t(result.checklistBn, result.checklistEn)}</p>
          </div>

          {result.aiAdviceEn && (
            <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}>
              <div className="font-bold mb-1" style={{ color: "var(--primary-green)" }}>
                {t("AI পর্যালোচনা (PII-মুক্ত):", "AI Readiness Review (PII-Redacted):")}
              </div>
              <p style={{ color: "var(--text-main)" }}>{t(result.aiAdviceBn ?? result.aiAdviceEn, result.aiAdviceEn)}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
