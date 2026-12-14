import crypto from "node:crypto";
import { z } from "zod";
import { BAZAAR_COMMODITIES } from "@/lib/civic-data";
import { computeZScoreAnomaly } from "@/lib/analytics-ml";
import { validateSafeExternalUrl } from "@/lib/url-safety";

const WebhookTestSchema = z.object({
  targetUrl: z.string().trim().min(8).max(400).optional(),
  eventType: z.enum(["bazaar.anomaly", "civic.hazard.high", "portal.advisory"]).default("bazaar.anomaly"),
  dryRun: z.boolean().default(true),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = WebhookTestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid webhook parameters" }, { status: 400 });
  }

  const anomalies = BAZAAR_COMMODITIES.map((item) => ({
    id: item.id,
    itemEn: item.itemEn,
    marketPriceBdt: item.marketPrice,
    tcbPriceBdt: item.tcbPrice,
    ...computeZScoreAnomaly(item.history14d, item.marketPrice),
  })).filter((a) => a.severity !== "normal");

  const payload = {
    eventId: crypto.randomUUID(),
    eventType: parsed.data.eventType,
    emittedAt: new Date().toISOString(),
    source: "jonogon-civic-platform",
    data:
      parsed.data.eventType === "bazaar.anomaly"
        ? { flaggedCommodities: anomalies }
        : parsed.data.eventType === "civic.hazard.high"
          ? { sampleTicket: "JNG-8821", severityScore: 9.4, department: "Dhaka WASA Zone-4" }
          : { noticeId: "notice-achallan-portal", title: "Use official A-Challan gateways" },
  };

  const bodyString = JSON.stringify(payload);
  const signingSecret = process.env.JONOGON_WEBHOOK_SECRET || "jonogon-public-demo-signing-key";
  const signature = crypto.createHmac("sha256", signingSecret).update(bodyString).digest("hex");

  if (parsed.data.dryRun || !parsed.data.targetUrl) {
    return Response.json({
      delivered: false,
      dryRun: true,
      signatureHeader: `sha256=${signature}`,
      payload,
    });
  }

  const safety = validateSafeExternalUrl(parsed.data.targetUrl);
  if (!safety.ok) {
    return Response.json({ error: safety.reason }, { status: 400 });
  }

  const startedAt = Date.now();
  try {
    const res = await fetch(safety.url.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Jonogon-Event": parsed.data.eventType,
        "X-Jonogon-Signature": `sha256=${signature}`,
      },
      body: bodyString,
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    return Response.json({
      delivered: res.ok,
      dryRun: false,
      statusCode: res.status,
      latencyMs: Date.now() - startedAt,
      signatureHeader: `sha256=${signature}`,
      payload,
    });
  } catch {
    return Response.json({
      delivered: false,
      dryRun: false,
      statusCode: null,
      latencyMs: Date.now() - startedAt,
      error: "Target webhook endpoint unreachable or timed out",
      signatureHeader: `sha256=${signature}`,
      payload,
    }, { status: 502 });
  }
}
