import { connection } from "next/server";
import { BAZAAR_COMMODITIES, VERIFIED_CIVIC_NOTICES } from "@/lib/civic-data";
import { computeZScoreAnomaly } from "@/lib/analytics-ml";
import { fetchLiveBangladeshTelemetry } from "@/lib/telemetry";

export async function GET(request: Request) {
  await connection();

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      request.signal.addEventListener("abort", () => {
        closed = true;
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      });

      const sendEvent = (event: string, data: unknown) => {
        if (closed) return;
        const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(payload));
      };

      try {
        const cities = await fetchLiveBangladeshTelemetry();
        const anomalies = BAZAAR_COMMODITIES.map((item) => ({
          id: item.id,
          itemEn: item.itemEn,
          itemBn: item.itemBn,
          ...computeZScoreAnomaly(item.history14d, item.marketPrice),
        })).filter((a) => a.severity !== "normal");

        sendEvent("telemetry", {
          timestamp: new Date().toISOString(),
          cities,
          anomalyCount: anomalies.length,
          topNotice: VERIFIED_CIVIC_NOTICES[0],
        });

        let tick = 0;
        const interval = setInterval(() => {
          if (closed) {
            clearInterval(interval);
            return;
          }
          tick += 1;
          const notice = VERIFIED_CIVIC_NOTICES[tick % VERIFIED_CIVIC_NOTICES.length];
          sendEvent("heartbeat", {
            tick,
            timestamp: new Date().toISOString(),
            dhakaAqi: cities[0]?.usAqi ?? 150,
            dhakaTempC: cities[0]?.temperatureC ?? 26,
            activeNoticeTitleEn: notice.titleEn,
            activeNoticeTitleBn: notice.titleBn,
          });

          // Close gracefully after 6 frames (~30s) so serverless function limits stay clean; EventSource auto-reconnects
          if (tick >= 6) {
            clearInterval(interval);
            closed = true;
            try {
              controller.close();
            } catch {
              // ignore
            }
          }
        }, 5000);
      } catch {
        try {
          controller.close();
        } catch {
          // ignore
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
