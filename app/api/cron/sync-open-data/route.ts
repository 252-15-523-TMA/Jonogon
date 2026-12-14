import { connection } from "next/server";
import { OFFICIAL_PORTALS } from "@/lib/civic-data";
import { getObservabilitySnapshot, markCronSync, setCached } from "@/lib/ttl-cache";
import { fetchLiveBangladeshTelemetry } from "@/lib/telemetry";

export async function GET(request: Request) {
  await connection();
  const configuredSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization");

  // Enforce Bearer secret if CRON_SECRET is configured in production
  if (configuredSecret && authHeader !== `Bearer ${configuredSecret}`) {
    return Response.json({ error: "Unauthorized cron invocation" }, { status: 401 });
  }

  const startedAt = Date.now();
  const telemetry = await fetchLiveBangladeshTelemetry();

  // Quick HEAD/GET availability check for top 4 official portals
  const portalHealth = await Promise.all(
    OFFICIAL_PORTALS.slice(0, 4).map(async (portal) => {
      const t0 = Date.now();
      try {
        const res = await fetch(portal.url, {
          method: "HEAD",
          signal: AbortSignal.timeout(3000),
          cache: "no-store",
        });
        return {
          id: portal.id,
          domain: portal.domain,
          reachable: res.status < 500,
          statusCode: res.status,
          latencyMs: Date.now() - t0,
        };
      } catch {
        return {
          id: portal.id,
          domain: portal.domain,
          reachable: false,
          statusCode: null,
          latencyMs: Date.now() - t0,
        };
      }
    })
  );

  setCached("cron:portal-health:v1", portalHealth, 30 * 60 * 1000);
  markCronSync();

  return Response.json({
    ok: true,
    syncedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    citiesRefreshed: telemetry.length,
    portalHealth,
    observability: getObservabilitySnapshot(),
  });
}
