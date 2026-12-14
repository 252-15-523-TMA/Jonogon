"use client";

import { useCallback, useMemo } from "react";
import { MapPin, Sparkles } from "lucide-react";
import { clusterCivicHotspots, type GeoReportPoint } from "@/lib/analytics-ml";
import CivicChart from "./CivicChart";

type ReportItem = {
  id: string;
  titleBn: string;
  titleEn: string;
  categoryBn: string;
  categoryEn: string;
  locationBn: string;
  locationEn: string;
  severity: string;
  severityScore: number;
  status: string;
  lat?: number;
  lng?: number;
};

const LOCATION_COORDS: { match: string; lat: number; lng: number }[] = [
  { match: "mirpur", lat: 23.8069, lng: 90.3687 },
  { match: "uttara", lat: 23.8759, lng: 90.3795 },
  { match: "dhanmondi", lat: 23.7461, lng: 90.3742 },
  { match: "motijheel", lat: 23.733, lng: 90.4172 },
  { match: "farmgate", lat: 23.7561, lng: 90.3872 },
];

function inferCoords(locationEn: string, index: number): { lat: number; lng: number } {
  const lower = locationEn.toLowerCase();
  const hit = LOCATION_COORDS.find((c) => lower.includes(c.match));
  if (hit) return { lat: hit.lat, lng: hit.lng };
  return {
    lat: 23.76 + ((index * 0.023) % 0.1),
    lng: 90.36 + ((index * 0.019) % 0.08),
  };
}

export default function CivicAnalyticsDashboard({
  reports,
  lang,
  darkMode,
}: {
  reports: ReportItem[];
  lang: "bn" | "en";
  darkMode: boolean;
}) {
  const t = useCallback((bn: string, en: string) => (lang === "bn" ? bn : en), [lang]);

  const categoryChartData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of reports) {
      const label = lang === "bn" ? r.categoryBn : r.categoryEn;
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return {
      labels: Array.from(counts.keys()),
      datasets: [
        {
          data: Array.from(counts.values()),
          backgroundColor: ["#006A4E", "#2563EB", "#EA580C", "#DC2626", "#7C3AED"],
          borderWidth: 0,
        },
      ],
    };
  }, [reports, lang]);

  const slaTrendData = useMemo(
    () => ({
      labels: ["D-6", "D-5", "D-4", "D-3", "D-2", "D-1", t("আজ", "Today")],
      datasets: [
        {
          label: t("দৈনিক গৃহীত অভিযোগ", "Incoming Civic Reports"),
          data: [14, 19, 17, 24, 22, 28, 25 + reports.length],
          borderColor: "#006A4E",
          backgroundColor: "rgba(0, 106, 78, 0.12)",
          tension: 0.3,
          fill: true,
        },
        {
          label: t("সমাধানকৃত টিকিট", "Resolved Within SLA"),
          data: [11, 15, 16, 20, 21, 25, 24],
          borderColor: "#2563EB",
          tension: 0.3,
          fill: false,
        },
      ],
    }),
    [reports.length, t]
  );

  const clusters = useMemo(() => {
    const geoPoints: GeoReportPoint[] = reports.map((r, idx) => {
      const coords = r.lat && r.lng ? { lat: r.lat, lng: r.lng } : inferCoords(r.locationEn, idx);
      return {
        id: r.id,
        lat: coords.lat,
        lng: coords.lng,
        severityScore: r.severityScore,
        categoryEn: r.categoryEn,
        categoryBn: r.categoryBn,
        locationEn: r.locationEn,
        locationBn: r.locationBn,
      };
    });
    return clusterCivicHotspots(geoPoints, 3);
  }, [reports]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl border shadow-sm" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}>
          <h3 className="text-sm font-bold mb-3" style={{ color: "var(--text-main)" }}>
            {t("বিভাগভিত্তিক অভিযোগের বিন্যাস", "Report Distribution by Category")}
          </h3>
          <CivicChart
            type="doughnut"
            data={categoryChartData}
            darkMode={darkMode}
            height={210}
            ariaLabel={t("অভিযোগের বিভাগ চার্ট", "Report category distribution chart")}
          />
        </div>

        <div className="p-4 rounded-2xl border shadow-sm" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}>
          <h3 className="text-sm font-bold mb-3" style={{ color: "var(--text-main)" }}>
            {t("৭-দিনের অভিযোগ ও SLA সমাধান প্রবণতা", "7-Day Report Intake vs SLA Resolution")}
          </h3>
          <CivicChart
            type="line"
            data={slaTrendData}
            darkMode={darkMode}
            height={210}
            ariaLabel={t("SLA প্রবণতা চার্ট", "SLA trend line chart")}
          />
        </div>
      </div>

      {/* K-Means Spatial Hotspot Clusters */}
      <div className="p-5 rounded-2xl border shadow-sm space-y-3" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" style={{ color: "var(--primary-green)" }} />
            <h3 className="text-sm font-bold" style={{ color: "var(--text-main)" }}>
              {t("এলাকাভিত্তিক ঝুঁকিপূর্ণ হটস্পট", "Priority Area Hazard Clusters")}
            </h3>
          </div>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded border" style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
            {t(`${clusters.length}টি এলাকা`, `${clusters.length} zones`)}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {clusters.map((cluster) => (
            <div key={cluster.clusterId} className="p-3.5 rounded-xl border space-y-1.5" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold inline-flex items-center gap-1" style={{ color: "var(--primary-green)" }}>
                  <MapPin className="w-3.5 h-3.5" />
                  {t(`ক্লাস্টার #${cluster.clusterId}`, `Cluster #${cluster.clusterId}`)}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300">
                  {t(`গড় ঝুঁকি ${cluster.avgSeverity}/১০`, `Avg Sev ${cluster.avgSeverity}/10`)}
                </span>
              </div>
              <div className="text-xs font-semibold truncate" style={{ color: "var(--text-main)" }}>
                {t(cluster.labelBn, cluster.labelEn)}
              </div>
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {t("প্রধান ধরন:", "Dominant:")} {t(cluster.dominantCategoryBn, cluster.dominantCategoryEn)} ({cluster.count})
              </div>
              <div className="text-[10px] font-mono" style={{ color: "var(--text-subtle)" }}>
                {t("অবস্থান:", "Area:")} {cluster.centroidLat}, {cluster.centroidLng}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
