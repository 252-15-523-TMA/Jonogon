"use client";

import { useCallback, useMemo, useState } from "react";
import { AlertTriangle, Download, Printer, TrendingUp } from "lucide-react";
import { computeDescriptiveStats, computeZScoreAnomaly, forecastLinearTrend } from "@/lib/analytics-ml";
import { BAZAAR_COMMODITIES } from "@/lib/civic-data";
import { toCSV, toJSONL } from "@/lib/formats";
import CivicChart from "./CivicChart";

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function BazaarWatchView({ lang, darkMode }: { lang: "bn" | "en"; darkMode: boolean }) {
  const t = useCallback((bn: string, en: string) => (lang === "bn" ? bn : en), [lang]);
  const [selectedId, setSelectedId] = useState(BAZAAR_COMMODITIES[0].id);
  const [chartMode, setChartMode] = useState<"forecast" | "spread">("forecast");

  const enriched = useMemo(
    () =>
      BAZAAR_COMMODITIES.map((item) => {
        const anomaly = computeZScoreAnomaly(item.history14d, item.marketPrice);
        const forecast = forecastLinearTrend(item.history14d, 7);
        const diff = item.marketPrice - item.tcbPrice;
        const spreadPct = Number(((diff / item.tcbPrice) * 100).toFixed(1));
        return { ...item, anomaly, forecast, diff, spreadPct };
      }),
    []
  );

  const selected = enriched.find((item) => item.id === selectedId) ?? enriched[0];
  const spreadStats = useMemo(() => computeDescriptiveStats(enriched.map((e) => e.spreadPct)), [enriched]);
  const anomalyCount = enriched.filter((e) => e.anomaly.severity !== "normal").length;

  const forecastChartData = useMemo(() => {
    const historyLabels = selected.history14d.map((_, i) => `D-${14 - i}`);
    const futureLabels = selected.forecast.predicted7d.map((_, i) => `+${i + 1}d`);
    const labels = [...historyLabels, ...futureLabels];

    const historySeries = [...selected.history14d, ...Array(7).fill(null)];
    const forecastSeries = [
      ...Array(13).fill(null),
      selected.history14d[selected.history14d.length - 1],
      ...selected.forecast.predicted7d,
    ];
    const tcbCeiling = Array(labels.length).fill(selected.tcbPrice);

    return {
      labels,
      datasets: [
        {
          label: t("খুচরা বাজার দর (১৪ দিন)", "Retail Market (14d)"),
          data: historySeries,
          borderColor: "#006A4E",
          backgroundColor: "rgba(0, 106, 78, 0.14)",
          tension: 0.28,
          fill: true,
        },
        {
          label: t("৭-দিনের পূর্বাভাস", "7-Day Forecast"),
          data: forecastSeries,
          borderColor: "#EA580C",
          borderDash: [6, 4],
          tension: 0.25,
          fill: false,
        },
        {
          label: t("টিসিবি নির্ধারিত মূল্য", "TCB Benchmark Cap"),
          data: tcbCeiling,
          borderColor: "#2563EB",
          borderDash: [3, 3],
          pointRadius: 0,
          fill: false,
        },
      ],
    };
  }, [selected, t]);

  const spreadBarData = useMemo(
    () => ({
      labels: enriched.map((e) => (lang === "bn" ? e.itemBn.split(" (")[0] : e.itemEn.split(" (")[0])),
      datasets: [
        {
          label: t("টিসিবি দর (৳)", "TCB Price (BDT)"),
          data: enriched.map((e) => e.tcbPrice),
          backgroundColor: "#006A4E",
          borderRadius: 6,
        },
        {
          label: t("খুচরা বাজার (৳)", "Retail Market (BDT)"),
          data: enriched.map((e) => e.marketPrice),
          backgroundColor: enriched.map((e) =>
            e.anomaly.severity === "anomaly" ? "#DC2626" : e.anomaly.severity === "elevated" ? "#D97706" : "#3B82F6"
          ),
          borderRadius: 6,
        },
      ],
    }),
    [enriched, lang, t]
  );

  const exportRows = enriched.map((e) => ({
    id: e.id,
    item_en: e.itemEn,
    tcb_price_bdt: e.tcbPrice,
    market_price_bdt: e.marketPrice,
    spread_bdt: e.diff,
    spread_pct: e.spreadPct,
    z_score: e.anomaly.zScore,
    anomaly_severity: e.anomaly.severity,
    forecast_7d_bdt: e.forecast.predicted7d[6],
    slope_per_day: e.forecast.slopePerDay,
  }));

  return (
    <div className="space-y-5">
      <div className="rounded-2xl p-5 sm:p-6 border shadow-sm space-y-5" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b pb-4" style={{ borderColor: "var(--border-color)" }}>
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold mb-1.5" style={{ backgroundColor: "var(--primary-green-light)", color: "var(--primary-green)" }}>
              <TrendingUp className="w-3.5 h-3.5" />
              {t("দৈনিক বাজার দর পর্যবেক্ষণ ও পূর্বাভাস", "Market Price Watch & 7-Day Forecast")}
            </span>
            <h3 className="text-lg sm:text-xl font-bold" style={{ color: "var(--text-main)" }}>
              {t("দৈনিক বাজার দর ও টিসিবি তুলনামূলক মনিটর", "Essential Commodity Price Watch & TCB Analytics")}
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              {t("গত ১৪ দিনের বাজার দরের প্রবণতা ও আগামী ৭ দিনের সম্ভাব্য দর পর্যালোচনা", "14-day retail trend monitoring and 7-day price projection against TCB fair benchmarks")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => triggerDownload("jonogon-bazaar-watch.csv", toCSV(exportRows), "text/csv;charset=utf-8")}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 hover:opacity-80"
              style={{ borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--text-main)" }}
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() => triggerDownload("jonogon-bazaar-watch.jsonl", toJSONL(exportRows), "application/x-ndjson")}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 hover:opacity-80"
              style={{ borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--text-main)" }}
            >
              <Download className="w-3.5 h-3.5" /> JSONL
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:opacity-90"
              style={{ backgroundColor: "var(--primary-green)" }}
            >
              <Printer className="w-3.5 h-3.5" /> {t("প্রিন্ট / PDF", "Print / PDF")}
            </button>
          </div>
        </div>

        {/* Statistical Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
            <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>{t("গড় বাজার ব্যবধান", "Mean Retail Spread")}</div>
            <div className="text-lg font-extrabold mt-0.5" style={{ color: "var(--text-main)" }}>+{spreadStats.mean}%</div>
            <div className="text-[10px]" style={{ color: "var(--text-subtle)" }}>{t(`মিডিয়ান: +${spreadStats.median}%`, `Median: +${spreadStats.median}%`)}</div>
          </div>
          <div className="p-3.5 rounded-xl border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
            <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>{t("অস্বাভাবিক মূল্যবৃদ্ধি", "Price Spike Alerts")}</div>
            <div className="text-lg font-extrabold mt-0.5" style={{ color: anomalyCount > 0 ? "var(--alert-red)" : "var(--primary-green)" }}>
              {anomalyCount} / {enriched.length}
            </div>
            <div className="text-[10px]" style={{ color: "var(--text-subtle)" }}>{t("স্বয়ংক্রিয় বাজার সতর্কতা", "Elevated retail variance")}</div>
          </div>
          <div className="p-3.5 rounded-xl border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
            <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>{t("নির্বাচিত পণ্যের ওঠানামা", "Selected Price Variance")}</div>
            <div className="text-lg font-extrabold mt-0.5" style={{ color: selected.anomaly.severity === "anomaly" ? "var(--alert-red)" : "var(--primary-green)" }}>
              {selected.anomaly.severity === "anomaly" ? t("উচ্চ বৃদ্ধি", "High Spike") : selected.anomaly.severity === "elevated" ? t("সামান্য বেশি", "Elevated") : t("স্বাভাবিক", "Normal")}
            </div>
            <div className="text-[10px]" style={{ color: "var(--text-subtle)" }}>{t(`১৪ দিনের পরিবর্তন: +${selected.anomaly.pctChange14d}%`, `14d change: +${selected.anomaly.pctChange14d}%`)}</div>
          </div>
          <div className="p-3.5 rounded-xl border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
            <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>{t("৭-দিন পর সম্ভাব্য দর", "Projected 7-Day Price")}</div>
            <div className="text-lg font-extrabold mt-0.5 text-orange-600 dark:text-orange-400">
              {selected.forecast.predicted7d[6]} ৳
            </div>
            <div className="text-[10px]" style={{ color: "var(--text-subtle)" }}>
              {t(`দৈনিক প্রবণতা: ${selected.forecast.slopePerDay >= 0 ? "+" : ""}${selected.forecast.slopePerDay} ৳/দিন`, `Daily trend: ${selected.forecast.slopePerDay >= 0 ? "+" : ""}${selected.forecast.slopePerDay} ৳/day`)}
            </div>
          </div>
        </div>

        {/* Interactive Chart.js Panel */}
        <div className="p-4 rounded-xl border space-y-3" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setChartMode("forecast")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${chartMode === "forecast" ? "text-white" : "border"}`}
                style={chartMode === "forecast" ? { backgroundColor: "var(--primary-green)" } : { borderColor: "var(--border-color)", color: "var(--text-main)" }}
              >
                {t("দর ও ৭-দিনের পূর্বাভাস", "Trend & 7-Day Forecast")}
              </button>
              <button
                type="button"
                onClick={() => setChartMode("spread")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${chartMode === "spread" ? "text-white" : "border"}`}
                style={chartMode === "spread" ? { backgroundColor: "var(--primary-green)" } : { borderColor: "var(--border-color)", color: "var(--text-main)" }}
              >
                {t("টিসিবি বনাম খুচরা তুলনা", "TCB vs Retail Comparison")}
              </button>
            </div>
            {chartMode === "forecast" && (
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                aria-label={t("পণ্য নির্বাচন করুন", "Select commodity")}
                className="px-3 py-1.5 rounded-lg border text-xs font-semibold outline-none"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)", color: "var(--text-main)" }}
              >
                {enriched.map((item) => (
                  <option key={item.id} value={item.id}>
                    {t(item.itemBn, item.itemEn)}
                  </option>
                ))}
              </select>
            )}
          </div>

          {chartMode === "forecast" ? (
            <CivicChart
              type="line"
              data={forecastChartData}
              darkMode={darkMode}
              height={250}
              ariaLabel={t("বাজার দর ও পূর্বাভাস চার্ট", "Commodity price trend and forecast chart")}
            />
          ) : (
            <CivicChart
              type="bar"
              data={spreadBarData}
              darkMode={darkMode}
              height={250}
              ariaLabel={t("টিসিবি ও খুচরা বাজার তুলনামূলক চার্ট", "TCB vs retail market comparison chart")}
            />
          )}
        </div>

        {/* Commodity Table with Z-Score Badges */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
                <th className="py-2.5 px-3 font-semibold">{t("পণ্যের নাম", "Commodity")}</th>
                <th className="py-2.5 px-3 font-semibold">{t("টিসিবি দর", "TCB Rate")}</th>
                <th className="py-2.5 px-3 font-semibold">{t("খুচরা বাজার", "Retail Market")}</th>
                <th className="py-2.5 px-3 font-semibold">{t("ব্যবধান", "Spread")}</th>
                <th className="py-2.5 px-3 font-semibold">{t("অবস্থা ও পূর্বাভাস", "Trend & 7d Forecast")}</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-color)" }}>
              {enriched.map((row) => {
                const isSelected = row.id === selectedId;
                return (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedId(row.id)}
                    className={`cursor-pointer transition hover:bg-black/5 dark:hover:bg-white/5 ${isSelected ? "bg-emerald-500/5" : ""}`}
                  >
                    <td className="py-3 px-3 font-bold" style={{ color: "var(--text-main)" }}>
                      <div>{t(row.itemBn, row.itemEn)}</div>
                      <div className="text-[10px] font-normal" style={{ color: "var(--text-muted)" }}>{t(row.sourceNoteBn, row.sourceNoteEn)}</div>
                    </td>
                    <td className="py-3 px-3 font-semibold" style={{ color: "var(--primary-green)" }}>
                      {row.tcbPrice} ৳
                    </td>
                    <td className="py-3 px-3 font-bold" style={{ color: "var(--text-main)" }}>
                      {row.marketPrice} ৳ / {t(row.unitBn, row.unitEn)}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          row.diff > 10
                            ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
                            : row.diff > 5
                              ? "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300"
                              : "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300"
                        }`}
                      >
                        +{row.diff} ৳ (+{row.spreadPct}%)
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        {row.anomaly.severity === "anomaly" && <AlertTriangle className="w-3.5 h-3.5 text-red-500" />}
                        <span className="font-semibold">
                          {row.anomaly.severity === "anomaly" ? t("সতর্কতা", "Spike") : row.anomaly.severity === "elevated" ? t("বাড়তি", "Rising") : t("স্বাভাবিক", "Normal")}
                        </span>
                        <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                          → {row.forecast.predicted7d[6]} ৳
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
          <span>
            {t(
              "অস্বাভাবিক অতিরিক্ত দাম নিলে ভোক্তা অধিকার সংরক্ষণ অধিদপ্তরের ১৬১২১ হটলাইনে অভিযোগ করুন।",
              "Report excessive overpricing above MRP to DNCRP consumer protection hotline 16121."
            )}
          </span>
          <a href="tel:16121" className="font-bold underline shrink-0" style={{ color: "var(--primary-green)" }}>
            {t("কল করুন ১৬১২১", "Call 16121")}
          </a>
        </div>
      </div>
    </div>
  );
}
