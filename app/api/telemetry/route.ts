import { connection } from "next/server";
import { fetchLiveBangladeshTelemetry } from "@/lib/telemetry";
import { getObservabilitySnapshot } from "@/lib/ttl-cache";

export async function GET() {
  await connection();
  const cities = await fetchLiveBangladeshTelemetry();
  const observability = getObservabilitySnapshot();

  return Response.json(
    {
      timestamp: new Date().toISOString(),
      cities,
      observability,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
