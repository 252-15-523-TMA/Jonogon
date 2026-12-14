"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  Bot,
  Building2,
  Database,
  Eye,
  FileCheck,
  Radio,
  Rss,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { computeZScoreAnomaly, forecastLinearTrend } from "@/lib/analytics-ml";
import { BAZAAR_COMMODITIES, OFFICIAL_PORTALS } from "@/lib/civic-data";
import CivicChart from "./CivicChart";

type TelemetryCity = {
  city: string;
  cityBn: string;
  temperatureC: number;
  usAqi: number;
  aqiStatusEn: string;
  aqiStatusBn: string;
};

export default function CivicIntelligenceBento({
  lang,
  darkMode,
  reportCount,
  onNavigate,
}: {
  lang: "bn" | "en";
  darkMode: boolean;
  reportCount: number;
  onNavigate: (page: string) => void;
}) {
  const t = useCallback((bn: string, en: string) => (lang === "bn" ? bn : en), [lang]);
  const [cities, setCities] = useState<TelemetryCity[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/telemetry", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<{ cities?: TelemetryCity[] }>) : null))
      .then((json) => {
        if (!cancelled && json?.cities) setCities(json.cities);
      })
      .catch(() => {
        // Ignore offline/network errors gracefully
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const topCommodity = BAZAAR_COMMODITIES[0];
  const topAnomaly = useMemo(
    () => computeZScoreAnomaly(topCommodity.history14d, topCommodity.marketPrice),
    [topCommodity]
  );
  const topForecast = useMemo(
    () => forecastLinearTrend(topCommodity.history14d, 7),
    [topCommodity]
  );

  const flaggedCount = useMemo(
    () =>
      BAZAAR_COMMODITIES.filter(
        (c) => computeZScoreAnomaly(c.history14d, c.marketPrice).severity !== "normal"
      ).length,
    []
  );

  const miniChartData = useMemo(() => {
    const labels = [
      ...topCommodity.history14d.map((_, i) => `D-${14 - i}`),
      ...topForecast.predicted7d.map((_, i) => `+${i + 1}d`),
    ];
    return {
      labels,
      datasets: [
        {
          label: t("বাজার দর (৳)", "Market (BDT)"),
          data: [...topCommodity.history14d, ...Array(7).fill(null)],
          borderColor: "#006A4E",
          backgroundColor: "rgba(0, 106, 78, 0.14)",
          tension: 0.3,
          pointRadius: 1.5,
          fill: true,
        },
        {
          label: t("৭-দিন পূর্বাভাস", "7d Forecast"),
          data: [
            ...Array(13).fill(null),
            topCommodity.history14d[topCommodity.history14d.length - 1],
            ...topForecast.predicted7d,
          ],
          borderColor: "#EA580C",
          borderDash: [4, 4],
          tension: 0.25,
          pointRadius: 1.5,
          fill: false,
        },
      ],
    };
  }, [topCommodity, topForecast, t]);

  const dhaka = cities[0];

  return (
    <section className="mt-8 space-y-5" aria-labelledby="civic-intelligence-heading">
      {/* Live National Civic Pulse Bar */}
      <div
        className="rounded-2xl border px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}
      >
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider"
            style={{ backgroundColor: "var(--primary-green-light)", color: "var(--primary-green)" }}
          >
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            {t("লাইভ নাগরিক পালস", "LIVE CIVIC PULSE")}
          </span>

          <button
            type="button"
            onClick={() => onNavigate("open-data")}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition hover:opacity-80"
            style={{ borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--text-main)" }}
          >
            <Radio className="h-3 w-3 text-emerald-600" />
            <span>
              {dhaka
                ? t(
                    `ঢাকা: ${dhaka.temperatureC}°C · AQI ${dhaka.usAqi}`,
                    `Dhaka: ${dhaka.temperatureC}°C · US AQI ${dhaka.usAqi}`
                  )
                : t("লাইভ পরিবেশ ও AQI স্ট্রিম", "Live AQI & Weather Stream")}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("bazaar-watch")}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition hover:opacity-80"
            style={{ borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--text-main)" }}
          >
            <TrendingUp className="h-3 w-3 text-orange-600" />
            <span>
              {t(
                `বাজার অ্যানোমালি: ${flaggedCount}টি পণ্যে সতর্কতা`,
                `Bazaar Z-Score Flags: ${flaggedCount} items`
              )}
            </span>
          </button>

          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
            style={{ borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--primary-green)" }}
          >
            <ShieldCheck className="h-3 w-3" />
            {t("অটো PII রেড্যাকশন + RAG সক্রিয়", "Auto PII Guard + Hybrid RAG")}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("open-data")}
          className="inline-flex items-center gap-1.5 text-xs font-bold hover:underline"
          style={{ color: "var(--primary-green)" }}
        >
          <span>{t("ওপেন ডেটা ও MCP খুলুন", "Open Data & MCP Hub")}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Section Title */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold mb-1.5"
            style={{ backgroundColor: "var(--primary-green-light)", color: "var(--primary-green)" }}
          >
            <Activity className="w-3.5 h-3.5" />
            {t("এআই-নেটিভ ডেটা স্ট্যাক ও নাগরিক টুলস", "AI-NATIVE CIVIC DATA & INTELLIGENCE STACK")}
          </span>
          <h2 id="civic-intelligence-heading" className="text-xl font-bold" style={{ color: "var(--text-main)" }}>
            {t("স্মার্ট বিশ্লেষণ, নিরাপত্তা যাচাই ও ওপেন ডেটা সেবা", "Real-Time Analytics, Verification & Open Infrastructure")}
          </h2>
        </div>
        <span className="text-xs" style={{ color: "var(--text-muted)" }}>
          {t(`${OFFICIAL_PORTALS.length}টি সরকারি পোর্টাল রেজিস্ট্রি সংযুক্ত`, `${OFFICIAL_PORTALS.length} verified .gov.bd portals indexed`)}
        </span>
      </div>

      {/* Bento Visual Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Card 1: Bazaar Watch Live Sparkline & Forecast (spans 2 columns on lg) */}
        <article
          className="lg:col-span-2 rounded-2xl border p-5 shadow-sm flex flex-col justify-between gap-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl" style={{ backgroundColor: "var(--primary-green-light)", color: "var(--primary-green)" }}>
                  <TrendingUp className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold" style={{ color: "var(--text-main)" }}>
                    {t("বাজার দর অ্যানোমালি ও ৭-দিনের পূর্বাভাস", "Bazaar Watch: Z-Score Anomaly & 7-Day OLS Forecast")}
                  </h3>
                  <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {t(`${topCommodity.itemBn} — Z-Score: +${topAnomaly.zScore}σ (টিসিবি: ${topCommodity.tcbPrice}৳ vs বাজার: ${topCommodity.marketPrice}৳)`, `${topCommodity.itemEn} — Z-Score: +${topAnomaly.zScore}σ (TCB: ${topCommodity.tcbPrice}৳ vs Market: ${topCommodity.marketPrice}৳)`)}
                  </p>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("bazaar-watch")}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 hover:opacity-90"
              style={{ backgroundColor: "var(--primary-green)" }}
            >
              <span>{t("পূর্ণ চার্ট দেখুন", "Full Analytics")}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-xl border p-3" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
            <CivicChart
              type="line"
              data={miniChartData}
              darkMode={darkMode}
              height={175}
              ariaLabel={t("নিত্যপণ্য বাজার দর স্পার্কলাইন", "Essential commodity price trend preview")}
            />
          </div>
        </article>

        {/* Card 2: Live Bangladesh Telemetry & SSE */}
        <article
          className="rounded-2xl border p-5 shadow-sm flex flex-col justify-between gap-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="p-2 rounded-xl" style={{ backgroundColor: "var(--primary-green-light)", color: "var(--primary-green)" }}>
                <Radio className="w-4 h-4" />
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                SSE + Open-Meteo
              </span>
            </div>
            <h3 className="text-sm font-bold" style={{ color: "var(--text-main)" }}>
              {t("লাইভ আবহাওয়া ও বায়ু মান (AQI)", "Live City Sensors & AQI Stream")}
            </h3>
            <p className="text-xs mt-1 mb-3" style={{ color: "var(--text-muted)" }}>
              {t("বাংলাদেশের প্রধান ৪টি শহরের রিয়েল-টাইম পরিবেশ ও বায়ু মানের সূচক।", "Real-time environmental telemetry streamed over Server-Sent Events.")}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(cities.length > 0
                ? cities.slice(0, 4)
                : [
                    { city: "Dhaka", cityBn: "ঢাকা", temperatureC: 26.4, usAqi: 158, aqiStatusEn: "Unhealthy", aqiStatusBn: "অস্বাস্থ্যকর" },
                    { city: "Chattogram", cityBn: "চট্টগ্রাম", temperatureC: 27.8, usAqi: 102, aqiStatusEn: "Sensitive", aqiStatusBn: "মাঝারি" },
                    { city: "Sylhet", cityBn: "সিলেট", temperatureC: 25.1, usAqi: 74, aqiStatusEn: "Moderate", aqiStatusBn: "মাঝারি" },
                    { city: "Rajshahi", cityBn: "রাজশাহী", temperatureC: 26.9, usAqi: 131, aqiStatusEn: "Sensitive", aqiStatusBn: "সংবেদনশীল" },
                  ]
              ).map((c) => (
                <div key={c.city} className="p-2 rounded-xl border text-xs" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                  <div className="font-bold truncate" style={{ color: "var(--text-main)" }}>{t(c.cityBn, c.city)}</div>
                  <div className="text-[11px] font-semibold" style={{ color: c.usAqi > 150 ? "var(--alert-red)" : "var(--primary-green)" }}>
                    AQI {c.usAqi} · {c.temperatureC}°C
                  </div>
                </div>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("open-data")}
            className="w-full py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:opacity-80"
            style={{ borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--primary-green)" }}
          >
            <span>{t("লাইভ স্ট্রিম দেখুন", "Open Telemetry & SSE")}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </article>

        {/* Card 3: Real Document Quality & Format Inspector */}
        <article
          className="rounded-2xl border p-5 shadow-sm flex flex-col justify-between gap-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="p-2 rounded-xl" style={{ backgroundColor: "var(--primary-green-light)", color: "var(--primary-green)" }}>
                <FileCheck className="w-4 h-4" />
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border" style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
                Canvas · PDF · CSV
              </span>
            </div>
            <h3 className="text-sm font-bold" style={{ color: "var(--text-main)" }}>
              {t("নথি স্পষ্টতা ও বাল্ক ফাইল পরীক্ষক", "Real Document & Bulk Data Inspector")}
            </h3>
            <p className="text-xs mt-1 leading-relaxed" style={{ color: "var(--text-muted)" }}>
              {t(
                "পাসপোর্ট/NID জমার আগে ছবির ঝাপসা ভাব (Blur), PDF হেডার, CSV/JSON/YAML/XML ফরম্যাট ও PII সুরক্ষা পরীক্ষা করুন।",
                "Check image sharpness via Canvas Laplacian variance, PDF headers, CSV/JSON/YAML/XML structure, and local PII scrubbing."
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("doc-checker")}
            className="w-full py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:opacity-80"
            style={{ borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--primary-green)" }}
          >
            <span>{t("নথি পরীক্ষা করুন", "Inspect a Document")}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </article>

        {/* Card 4: Portal Safety, RumorBuster & .eml Parser */}
        <article
          className="rounded-2xl border p-5 shadow-sm flex flex-col justify-between gap-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="p-2 rounded-xl" style={{ backgroundColor: "var(--alert-red-light)", color: "var(--alert-red)" }}>
                <ShieldAlert className="w-4 h-4" />
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border" style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
                SSRF-Safe · AI · .eml
              </span>
            </div>
            <h3 className="text-sm font-bold" style={{ color: "var(--text-main)" }}>
              {t("স্ক্যাম পোর্টাল, গুজব ও ইমেইল বিশ্লেষক", "Phishing Guard, Fact-Check & Notice Parser")}
            </h3>
            <p className="text-xs mt-1 leading-relaxed" style={{ color: "var(--text-muted)" }}>
              {t(
                ".gov.bd লাইভ ডোমেইন ও নকল লিংক শনাক্তকরণ, সরকারি গেজেটভিত্তিক গুজব যাচাই এবং .eml/SMS নোটিশ পার্সিং।",
                "Live .gov.bd SSL & typosquatting probe, AI + Gazette rumor verification, and forwarded .eml/SMS notice parsing."
              )}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onNavigate("scam-detector")}
              className="py-2 px-2 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 hover:opacity-80"
              style={{ borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--alert-red)" }}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{t("লিংক যাচাই", "Scam Guard")}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("rumor-buster")}
              className="py-2 px-2 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 hover:opacity-80"
              style={{ borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--primary-green)" }}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{t("গুজব যাচাই", "Fact-Check")}</span>
            </button>
          </div>
        </article>

        {/* Card 5: Open Data, MCP Server & GovCopilot K-Means */}
        <article
          className="rounded-2xl border p-5 shadow-sm flex flex-col justify-between gap-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="p-2 rounded-xl" style={{ backgroundColor: "var(--primary-green-light)", color: "var(--primary-green)" }}>
                <Database className="w-4 h-4" />
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border" style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
                MCP · OpenAPI · RSS
              </span>
            </div>
            <h3 className="text-sm font-bold" style={{ color: "var(--text-main)" }}>
              {t("ওপেন ডেটা, MCP ও GovCopilot অডিট", "Open Data API, MCP & K-Means Triage")}
            </h3>
            <p className="text-xs mt-1 leading-relaxed" style={{ color: "var(--text-muted)" }}>
              {t(
                `JSON/CSV/YAML/XML/GeoJSON এক্সপোর্ট, MCP টুল সার্ভার, স্বাক্ষরিত ওয়েবহুক এবং ${reportCount}টি নাগরিক রিপোর্টের K-Means ক্লাস্টারিং।`,
                `7-format Open Data API, MCP JSON-RPC tools, signed webhooks, RSS feed, and K-Means clustering across ${reportCount} civic reports.`
              )}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onNavigate("open-data")}
              className="py-2 px-2 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 hover:opacity-80"
              style={{ borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--primary-green)" }}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>{t("MCP ও API", "Open Data")}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("govcopilot")}
              className="py-2 px-2 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 hover:opacity-80"
              style={{ borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--text-main)" }}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>GovCopilot</span>
            </button>
          </div>
        </article>
      </div>

      {/* Developer Quick Protocol Strip */}
      <div
        className="rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-muted)" }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold" style={{ color: "var(--text-main)" }}>
            {t("পাবলিক ইন্টিগ্রেশন এন্ডপয়েন্ট:", "Public Integration Endpoints:")}
          </span>
          <a href="/api/openapi.json" target="_blank" rel="noopener noreferrer" className="px-2 py-0.5 rounded border font-mono text-[11px] hover:opacity-80" style={{ borderColor: "var(--border-color)", backgroundColor: "var(--surface)", color: "var(--primary-green)" }}>
            /api/openapi.json
          </a>
          <a href="/api/mcp" target="_blank" rel="noopener noreferrer" className="px-2 py-0.5 rounded border font-mono text-[11px] hover:opacity-80" style={{ borderColor: "var(--border-color)", backgroundColor: "var(--surface)", color: "var(--primary-green)" }}>
            /api/mcp
          </a>
          <a href="/api/feed.xml" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[11px] hover:opacity-80" style={{ borderColor: "var(--border-color)", backgroundColor: "var(--surface)", color: "var(--primary-green)" }}>
            <Rss className="w-3 h-3" /> /api/feed.xml
          </a>
          <a href="/api/v1/open-data?dataset=services&format=csv" target="_blank" rel="noopener noreferrer" className="px-2 py-0.5 rounded border font-mono text-[11px] hover:opacity-80" style={{ borderColor: "var(--border-color)", backgroundColor: "var(--surface)", color: "var(--primary-green)" }}>
            /api/v1/open-data
          </a>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("open-data")}
          className="font-bold underline"
          style={{ color: "var(--primary-green)" }}
        >
          {t("সব API পরীক্ষা করুন →", "Explore API Console →")}
        </button>
      </div>
    </section>
  );
}
