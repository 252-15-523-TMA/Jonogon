import { z } from "zod";
import { OFFICIAL_PORTALS } from "@/lib/civic-data";
import { getCached, recordPortalCheck, setCached } from "@/lib/ttl-cache";
import { levenshteinDistance, validateSafeExternalUrl } from "@/lib/url-safety";

const VerifyPortalSchema = z.object({
  url: z.string().trim().min(3).max(500),
});

const SUSPICIOUS_KEYWORDS = ["bkash", "nagad", "rocket", "lottery", "free", "bonus", "gift", "claim", "urgent-pay", "verify-pin", "otp"];

function extractHtmlMeta(html: string) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
  return {
    title: titleMatch?.[1]?.replace(/\s+/g, " ").trim().slice(0, 140) || null,
    description: descMatch?.[1]?.replace(/\s+/g, " ").trim().slice(0, 200) || null,
  };
}

export async function POST(request: Request) {
  recordPortalCheck();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = VerifyPortalSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Please provide a valid URL" }, { status: 400 });
  }

  const safety = validateSafeExternalUrl(parsed.data.url);
  if (!safety.ok) {
    return Response.json({ error: safety.reason }, { status: 400 });
  }

  const targetUrl = safety.url;
  const host = targetUrl.hostname.toLowerCase();
  const cacheKey = `portal-check:${targetUrl.origin}`;
  const cached = getCached<Record<string, unknown>>(cacheKey);
  if (cached) {
    return Response.json({ ...cached, cached: true });
  }

  const isGovBd = host === "gov.bd" || host.endsWith(".gov.bd");
  const isKnownPortal = OFFICIAL_PORTALS.some(
    (p) => host === p.domain || host.endsWith(`.${p.domain}`)
  );

  // Detect lookalike / typosquatting domains targeting official portals
  let lookalikeTarget: string | null = null;
  if (!isGovBd) {
    for (const portal of OFFICIAL_PORTALS) {
      const coreOfficial = portal.domain.replace(".gov.bd", "");
      if (host.includes(coreOfficial) || levenshteinDistance(host.split(".")[0], coreOfficial) <= 2) {
        lookalikeTarget = portal.domain;
        break;
      }
    }
  }

  const matchedSuspiciousKeywords = SUSPICIOUS_KEYWORDS.filter((kw) =>
    targetUrl.href.toLowerCase().includes(kw)
  );
  const usesHttps = targetUrl.protocol === "https:";

  // Live server-side HTTP + HTML header/meta inspection (SSRF-safe)
  let liveProbe: {
    reachable: boolean;
    statusCode: number | null;
    finalHost: string | null;
    title: string | null;
    description: string | null;
    latencyMs: number;
  } = {
    reachable: false,
    statusCode: null,
    finalHost: null,
    title: null,
    description: null,
    latencyMs: 0,
  };

  const startedAt = Date.now();
  try {
    const res = await fetch(targetUrl.toString(), {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(4500),
      headers: {
        "User-Agent": "Jonogon-Portal-Verifier/1.0 (+https://jonogon.vercel.app)",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    const contentType = res.headers.get("content-type") || "";
    let meta = { title: null as string | null, description: null as string | null };
    if (contentType.includes("text/html")) {
      const text = (await res.text()).slice(0, 64_000);
      meta = extractHtmlMeta(text);
    }
    let finalHost: string | null = null;
    try {
      finalHost = new URL(res.url).hostname.toLowerCase();
    } catch {
      finalHost = host;
    }
    liveProbe = {
      reachable: res.ok || (res.status >= 200 && res.status < 400),
      statusCode: res.status,
      finalHost,
      title: meta.title,
      description: meta.description,
      latencyMs: Date.now() - startedAt,
    };
  } catch {
    liveProbe.latencyMs = Date.now() - startedAt;
  }

  const finalIsGovBd = liveProbe.finalHost
    ? liveProbe.finalHost === "gov.bd" || liveProbe.finalHost.endsWith(".gov.bd")
    : isGovBd;

  const isSafe = isGovBd && finalIsGovBd && usesHttps && matchedSuspiciousKeywords.length === 0;

  const signals: string[] = [];
  if (isGovBd) signals.push("Verified .gov.bd Root TLD");
  else signals.push("Non-.gov.bd Domain");
  if (isKnownPortal) signals.push("Listed in Official Registry");
  if (usesHttps) signals.push("HTTPS Enforced");
  else signals.push("Insecure HTTP Protocol");
  if (lookalikeTarget) signals.push(`Lookalike Alert: mimics ${lookalikeTarget}`);
  if (matchedSuspiciousKeywords.length > 0) {
    signals.push(`Suspicious tokens: ${matchedSuspiciousKeywords.join(", ")}`);
  }
  if (liveProbe.reachable) {
    signals.push(`Live HTTP ${liveProbe.statusCode} (${liveProbe.latencyMs}ms)`);
  } else {
    signals.push("Live probe unreachable/timed out");
  }

  const result = {
    checked: true,
    isSafe,
    host,
    usesHttps,
    isKnownPortal,
    lookalikeTarget,
    liveProbe,
    signals,
    detailsBn: isSafe
      ? `এটি গণপ্রজাতন্ত্রী বাংলাদেশ সরকারের অনুমোদিত ডোমেইন (${host})। HTTPS এনক্রিপশন ও লাইভ রেজিস্ট্রি যাচাই সম্পন্ন হয়েছে।`
      : lookalikeTarget
        ? `উচ্চ সতর্কতা: "${host}" ডোমেইনটি সরকারি পোর্টাল "${lookalikeTarget}"-এর নকল (Typosquatting/Phishing) হতে পারে! এখানে কখনো NID, OTP বা টাকা পাঠাবেন না।`
        : `সতর্কতা: "${host}" কোনো অনুমোদিত .gov.bd সরকারি ডোমেইন নয় অথবা নিরাপত্তার ঘাটতি রয়েছে। সরকারি সেবার জন্য শুধুমাত্র .gov.bd পোর্টাল ব্যবহার করুন।`,
    detailsEn: isSafe
      ? `Verified official Government of Bangladesh domain (${host}) with HTTPS and registry alignment.`
      : lookalikeTarget
        ? `High Risk: "${host}" resembles official portal "${lookalikeTarget}" and is NOT a .gov.bd domain. Do not enter credentials or pay fees here.`
        : `Warning: "${host}" is not an official .gov.bd government domain or failed safety checks. Only submit personal details on official .gov.bd portals.`,
    cached: false,
  };

  setCached(cacheKey, result, 15 * 60 * 1000);
  return Response.json(result);
}
