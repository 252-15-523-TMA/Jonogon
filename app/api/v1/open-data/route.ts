import { connection } from "next/server";
import { TRANSPORT_ROUTES } from "@/app/transport-data";
import { computeZScoreAnomaly, forecastLinearTrend } from "@/lib/analytics-ml";
import {
  BAZAAR_COMMODITIES,
  CIVIC_KNOWLEDGE_CHUNKS,
  OFFICIAL_FEE_SCHEDULE,
  OFFICIAL_PORTALS,
  VERIFIED_CIVIC_NOTICES,
} from "@/lib/civic-data";
import { toCSV, toJSONL, toMarkdownTable, toXML, toYAML, type ExportFormat } from "@/lib/formats";

export async function GET(request: Request) {
  await connection();
  const { searchParams } = new URL(request.url);
  const dataset = (searchParams.get("dataset") || "services").toLowerCase();
  const format = (searchParams.get("format") || "json").toLowerCase() as ExportFormat;
  const download = searchParams.get("download") === "1";

  let rows: Record<string, unknown>[] = [];
  const filenameBase = `jonogon-${dataset}`;

  if (dataset === "services") {
    rows = CIVIC_KNOWLEDGE_CHUNKS.filter((c) => c.category === "service").map((c) => ({
      id: c.id,
      title_en: c.titleEn,
      title_bn: c.titleBn,
      summary_en: c.contentEn,
      official_url: c.url,
    }));
  } else if (dataset === "fees") {
    rows = OFFICIAL_FEE_SCHEDULE.map((f) => ({
      id: f.id,
      category: f.category,
      name_en: f.nameEn,
      name_bn: f.nameBn,
      regular_fee_bdt: f.regularFeeBdt,
      urgent_fee_bdt: f.urgentFeeBdt,
      challan_code: f.challanCode,
      vat_included: f.vatIncluded,
      official_portal: f.officialPortal,
    }));
  } else if (dataset === "bazaar") {
    rows = BAZAAR_COMMODITIES.map((b) => {
      const z = computeZScoreAnomaly(b.history14d, b.marketPrice);
      const fc = forecastLinearTrend(b.history14d, 7);
      return {
        id: b.id,
        item_en: b.itemEn,
        item_bn: b.itemBn,
        tcb_price_bdt: b.tcbPrice,
        market_price_bdt: b.marketPrice,
        spread_bdt: b.marketPrice - b.tcbPrice,
        z_score: z.zScore,
        anomaly_severity: z.severity,
        forecast_day7_bdt: fc.predicted7d[6],
        unit: b.unitEn,
      };
    });
  } else if (dataset === "transport") {
    if (format === "geojson") {
      const featureCollection = {
        type: "FeatureCollection",
        features: TRANSPORT_ROUTES.flatMap((route) => [
          {
            type: "Feature",
            properties: {
              id: route.id,
              type: route.type,
              title_en: route.titleEn,
              title_bn: route.titleBn,
              operator: route.operatorEn,
              distance_km: route.distanceKm,
            },
            geometry: {
              type: "LineString",
              coordinates: route.waypoints.map(([lat, lng]) => [lng, lat]),
            },
          },
          ...route.stations.map((st) => ({
            type: "Feature",
            properties: {
              route_id: route.id,
              station_en: st.nameEn,
              station_bn: st.nameBn,
              fare_from_start: st.fareFromStartEn || "",
            },
            geometry: {
              type: "Point",
              coordinates: [st.lng, st.lat],
            },
          })),
        ]),
      };
      return new Response(JSON.stringify(featureCollection, null, 2), {
        headers: {
          "Content-Type": "application/geo+json; charset=utf-8",
          ...(download ? { "Content-Disposition": `attachment; filename="${filenameBase}.geojson"` } : {}),
        },
      });
    }
    rows = TRANSPORT_ROUTES.map((r) => ({
      id: r.id,
      type: r.type,
      title_en: r.titleEn,
      title_bn: r.titleBn,
      operator_en: r.operatorEn,
      distance_km: r.distanceKm,
      duration_en: r.durationEn,
      station_count: r.stations.length,
    }));
  } else if (dataset === "portals") {
    rows = OFFICIAL_PORTALS.map((p) => ({
      id: p.id,
      name_en: p.nameEn,
      name_bn: p.nameBn,
      domain: p.domain,
      url: p.url,
      agency_en: p.agencyEn,
    }));
  } else if (dataset === "notices") {
    rows = VERIFIED_CIVIC_NOTICES.map((n) => ({
      id: n.id,
      published_at: n.publishedAt,
      category: n.category,
      title_en: n.titleEn,
      title_bn: n.titleBn,
      source_en: n.sourceNameEn,
      source_url: n.sourceUrl,
    }));
  } else {
    return Response.json(
      { error: "Unknown dataset. Valid values: services, fees, bazaar, transport, portals, notices" },
      { status: 400 }
    );
  }

  let body: string;
  let contentType = "application/json; charset=utf-8";
  let ext = "json";

  switch (format) {
    case "csv":
      body = toCSV(rows);
      contentType = "text/csv; charset=utf-8";
      ext = "csv";
      break;
    case "jsonl":
      body = toJSONL(rows);
      contentType = "application/x-ndjson; charset=utf-8";
      ext = "jsonl";
      break;
    case "yaml":
      body = toYAML(rows);
      contentType = "text/yaml; charset=utf-8";
      ext = "yaml";
      break;
    case "xml":
      body = toXML(rows, `jonogon_${dataset}`, "item");
      contentType = "application/xml; charset=utf-8";
      ext = "xml";
      break;
    case "markdown":
      body = `# Jonogon Open Dataset: ${dataset}\n\n${toMarkdownTable(rows)}`;
      contentType = "text/markdown; charset=utf-8";
      ext = "md";
      break;
    case "geojson":
      return Response.json({ error: "GeoJSON format is supported for dataset=transport" }, { status: 400 });
    case "json":
    default:
      body = JSON.stringify({ dataset, count: rows.length, generatedAt: new Date().toISOString(), records: rows }, null, 2);
      contentType = "application/json; charset=utf-8";
      ext = "json";
      break;
  }

  return new Response(body, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
      ...(download ? { "Content-Disposition": `attachment; filename="${filenameBase}.${ext}"` } : {}),
    },
  });
}
