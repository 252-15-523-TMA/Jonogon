"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bot,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  LoaderCircle,
  Radio,
  RefreshCw,
  Rss,
  Send,
  ShieldCheck,
  Terminal,
  Webhook,
} from "lucide-react";
import CivicChart from "./CivicChart";

type CityTelemetry = {
  city: string;
  cityBn: string;
  temperatureC: number;
  humidityPct: number;
  windKmh: number;
  usAqi: number;
  pm25: number;
  pm10: number;
  aqiStatusEn: string;
  aqiStatusBn: string;
  source: string;
  updatedAt: string;
};

type ObservabilitySnapshot = {
  hits: number;
  misses: number;
  sets: number;
  entries: number;
  piiRedactionsTotal: number;
  lastCronSyncAt: string | null;
  portalChecksTotal: number;
  ragQueriesTotal: number;
  hitRatePercent: number;
  cacheBackend: string;
};

type SseFrame = {
  id: number;
  event: string;
  timestamp: string;
  summary: string;
};

const MCP_SAMPLE_ARGS: Record<string, string> = {
  search_citizen_services: '{\n  "query": "passport fee",\n  "topK": 3\n}',
  calculate_government_fee: '{\n  "serviceId": "passport-48-10"\n}',
  search_transport_routes: '{\n  "query": "Motijheel"\n}',
  get_bazaar_anomalies: "{}",
  resolve_document_dependencies: '{\n  "targetId": "pcc"\n}',
};

export default function OpenDataObservatoryView({ lang, darkMode }: { lang: "bn" | "en"; darkMode: boolean }) {
  const t = useCallback((bn: string, en: string) => (lang === "bn" ? bn : en), [lang]);
  const [activeTab, setActiveTab] = useState<"telemetry" | "opendata" | "mcp" | "webhooks" | "observability">("telemetry");

  // Telemetry & SSE State
  const [cities, setCities] = useState<CityTelemetry[]>([]);
  const [observability, setObservability] = useState<ObservabilitySnapshot | null>(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);
  const [sseFrames, setSseFrames] = useState<SseFrame[]>([]);

  // Open Data Converter State
  const [dataset, setDataset] = useState("services");
  const [format, setFormat] = useState("json");
  const [openDataPreview, setOpenDataPreview] = useState("");
  const [loadingOpenData, setLoadingOpenData] = useState(false);
  const [copiedPreview, setCopiedPreview] = useState(false);

  // MCP Playground State
  const [mcpTool, setMcpTool] = useState("search_citizen_services");
  const [mcpArgsText, setMcpArgsText] = useState(MCP_SAMPLE_ARGS.search_citizen_services);
  const [mcpResponse, setMcpResponse] = useState("");
  const [runningMcp, setRunningMcp] = useState(false);

  // Webhook Tester State
  const [webhookEvent, setWebhookEvent] = useState<"bazaar.anomaly" | "civic.hazard.high" | "portal.advisory">("bazaar.anomaly");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookDryRun, setWebhookDryRun] = useState(true);
  const [webhookOutput, setWebhookOutput] = useState("");
  const [sendingWebhook, setSendingWebhook] = useState(false);

  // Cron Sync State
  const [cronResult, setCronResult] = useState("");
  const [runningCron, setRunningCron] = useState(false);

  const loadTelemetry = useCallback(async () => {
    setLoadingTelemetry(true);
    try {
      const res = await fetch("/api/telemetry", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as { cities: CityTelemetry[]; observability: ObservabilitySnapshot };
        setCities(json.cities);
        setObservability(json.observability);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoadingTelemetry(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/telemetry", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<{ cities: CityTelemetry[]; observability: ObservabilitySnapshot }>) : null))
      .then((json) => {
        if (cancelled || !json) return;
        setCities(json.cities);
        setObservability(json.observability);
      })
      .catch(() => {
        // Ignore transient network errors
      })
      .finally(() => {
        if (!cancelled) setLoadingTelemetry(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Connect live Server-Sent Events (SSE) stream when telemetry tab is active
  useEffect(() => {
    if (activeTab !== "telemetry") return;
    const source = new EventSource("/api/civic-stream");
    source.onopen = () => setSseConnected(true);
    source.onerror = () => setSseConnected(false);

    source.addEventListener("telemetry", (ev) => {
      try {
        const data = JSON.parse(ev.data) as { timestamp: string; anomalyCount: number; cities?: CityTelemetry[] };
        if (data.cities) setCities(data.cities);
        setSseFrames((prev) => [
          {
            id: Date.now(),
            event: "telemetry",
            timestamp: data.timestamp,
            summary: `Synced ${data.cities?.length ?? 0} city sensors · ${data.anomalyCount} market anomalies flagged`,
          },
          ...prev.slice(0, 7),
        ]);
      } catch {
        // ignore parse errors
      }
    });

    source.addEventListener("heartbeat", (ev) => {
      try {
        const data = JSON.parse(ev.data) as { tick: number; timestamp: string; dhakaAqi: number; activeNoticeTitleEn: string };
        setSseFrames((prev) => [
          {
            id: Date.now() + data.tick,
            event: `heartbeat #${data.tick}`,
            timestamp: data.timestamp,
            summary: `Dhaka US AQI ${data.dhakaAqi} · ${data.activeNoticeTitleEn}`,
          },
          ...prev.slice(0, 7),
        ]);
      } catch {
        // ignore
      }
    });

    return () => {
      setSseConnected(false);
      source.close();
    };
  }, [activeTab]);

  // Fetch Open Data preview
  useEffect(() => {
    if (activeTab !== "opendata") return;
    let cancelled = false;
    fetch(`/api/v1/open-data?dataset=${encodeURIComponent(dataset)}&format=${encodeURIComponent(format)}`, { cache: "no-store" })
      .then((res) => res.text())
      .then((text) => {
        if (!cancelled) setOpenDataPreview(text);
      })
      .catch(() => {
        if (!cancelled) setOpenDataPreview("Failed to load dataset preview.");
      })
      .finally(() => {
        if (!cancelled) setLoadingOpenData(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, dataset, format]);

  const executeMcpCall = async () => {
    setRunningMcp(true);
    setMcpResponse("");
    try {
      const parsedArgs = JSON.parse(mcpArgsText) as Record<string, unknown>;
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: mcpTool, arguments: parsedArgs },
        }),
      });
      const json = await res.json();
      setMcpResponse(JSON.stringify(json, null, 2));
    } catch (err) {
      setMcpResponse(JSON.stringify({ error: err instanceof Error ? err.message : "Invalid JSON arguments" }, null, 2));
    } finally {
      setRunningMcp(false);
    }
  };

  const dispatchWebhook = async () => {
    setSendingWebhook(true);
    setWebhookOutput("");
    try {
      const res = await fetch("/api/webhooks/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventType: webhookEvent,
          dryRun: webhookDryRun,
          ...(webhookUrl.trim() ? { targetUrl: webhookUrl.trim() } : {}),
        }),
      });
      const json = await res.json();
      setWebhookOutput(JSON.stringify(json, null, 2));
    } catch {
      setWebhookOutput(JSON.stringify({ error: "Failed to run webhook test" }, null, 2));
    } finally {
      setSendingWebhook(false);
    }
  };

  const triggerCronSync = async () => {
    setRunningCron(true);
    try {
      const res = await fetch("/api/cron/sync-open-data", { cache: "no-store" });
      const json = (await res.json()) as { observability?: ObservabilitySnapshot };
      setCronResult(JSON.stringify(json, null, 2));
      if (json.observability) setObservability(json.observability);
    } catch {
      setCronResult(JSON.stringify({ error: "Sync failed" }, null, 2));
    } finally {
      setRunningCron(false);
    }
  };

  const aqiChartData = useMemo(
    () => ({
      labels: cities.map((c) => (lang === "bn" ? c.cityBn : c.city)),
      datasets: [
        {
          label: t("US AQI (বায়ু মান সূচক)", "US AQI"),
          data: cities.map((c) => c.usAqi),
          backgroundColor: cities.map((c) => (c.usAqi > 150 ? "#DC2626" : c.usAqi > 100 ? "#EA580C" : "#006A4E")),
          borderRadius: 6,
        },
        {
          label: "PM2.5 (μg/m³)",
          data: cities.map((c) => c.pm25),
          backgroundColor: "#3B82F6",
          borderRadius: 6,
        },
      ],
    }),
    [cities, lang, t]
  );

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl p-5 sm:p-6 border shadow-sm space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold mb-1.5" style={{ backgroundColor: "var(--primary-green-light)", color: "var(--primary-green)" }}>
              <Database className="w-3.5 h-3.5" />
              {t("ওপেন ডেটা, লাইভ টেলিমেট্রি ও ডেভেলপার API", "Open Data, Live Telemetry, MCP & Outbound APIs")}
            </span>
            <h2 className="text-lg sm:text-xl font-bold" style={{ color: "var(--text-main)" }}>
              {t("জনগণ পাবলিক ডেটা অবজারভেটরি ও ইন্টিগ্রেশন হাব", "Jonogon Open Data Observatory & Developer Hub")}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              {t(
                "সরাসরি আবহাওয়া ও বায়ু মান (Open-Meteo), SSE স্ট্রিম, ৭-ফরম্যাট ওপেন ডেটা, MCP সার্ভার, OpenAPI 3.1 এবং HMAC ওয়েব-হুক।",
                "Real-time Open-Meteo environmental telemetry, Server-Sent Events stream, 7-format Open Data API, MCP JSON-RPC server, and signed webhooks."
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="/api/openapi.json"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 hover:opacity-80"
              style={{ borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--text-main)" }}
            >
              <span>OpenAPI 3.1</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/api/feed.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 hover:opacity-80"
              style={{ borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--primary-green)" }}
            >
              <Rss className="w-3.5 h-3.5" />
              <span>RSS 2.0 Feed</span>
            </a>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex flex-wrap gap-2 pt-2 border-t" style={{ borderColor: "var(--border-color)" }}>
          {[
            { id: "telemetry", icon: Radio, label: t("লাইভ সেন্সর ও SSE", "Live Telemetry & SSE") },
            { id: "opendata", icon: Download, label: t("ওপেন ডেটা কনভার্টার", "Open Data (7 Formats)") },
            { id: "mcp", icon: Bot, label: t("MCP সার্ভার টেস্টার", "MCP Server Playground") },
            { id: "webhooks", icon: Webhook, label: t("ওয়েবহুক ও OpenAPI", "Signed Webhooks") },
            { id: "observability", icon: Activity, label: t("সিস্টেম অবজারভেবিলিটি", "Observability & Cron") },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition ${active ? "text-white shadow-xs" : "border hover:opacity-80"}`}
                style={
                  active
                    ? { backgroundColor: "var(--primary-green)" }
                    : { borderColor: "var(--border-color)", backgroundColor: "var(--background)", color: "var(--text-main)" }
                }
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Live IoT / Environmental Telemetry & SSE */}
      {activeTab === "telemetry" && (
        <div className="space-y-4">
          <div className="rounded-2xl p-5 border shadow-sm space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${sseConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
                <h3 className="text-sm font-bold" style={{ color: "var(--text-main)" }}>
                  {t("বাংলাদেশ পরিবেশ ও বায়ু মান টেলিমেট্রি (Open-Meteo)", "Bangladesh Air Quality & Weather Telemetry (Open-Meteo)")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void loadTelemetry()}
                disabled={loadingTelemetry}
                className="px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1"
                style={{ borderColor: "var(--border-color)", color: "var(--text-main)" }}
              >
                <RefreshCw className={`w-3 h-3 ${loadingTelemetry ? "animate-spin" : ""}`} />
                {t("রিফ্রেশ", "Refresh")}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {cities.map((c) => (
                <div key={c.city} className="p-3.5 rounded-xl border space-y-1.5" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm" style={{ color: "var(--text-main)" }}>{t(c.cityBn, c.city)}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                      {c.temperatureC}°C
                    </span>
                  </div>
                  <div className="text-xs font-semibold" style={{ color: c.usAqi > 150 ? "var(--alert-red)" : "var(--primary-green)" }}>
                    US AQI: {c.usAqi} ({t(c.aqiStatusBn, c.aqiStatusEn)})
                  </div>
                  <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    PM2.5: {c.pm25} · {t("আর্দ্রতা", "Humidity")}: {c.humidityPct}% · {c.windKmh} km/h
                  </div>
                </div>
              ))}
            </div>

            {cities.length > 0 && (
              <div className="p-3 rounded-xl border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <CivicChart type="bar" data={aqiChartData} darkMode={darkMode} height={210} ariaLabel={t("বাংলাদেশ শহরভিত্তিক বায়ু মান চার্ট", "Bangladesh city AQI bar chart")} />
              </div>
            )}

            {/* Real-time SSE Feed Log */}
            <div className="p-3.5 rounded-xl border space-y-2" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
              <div className="flex items-center justify-between text-xs font-bold" style={{ color: "var(--text-main)" }}>
                <span>{t("লাইভ Server-Sent Events (SSE) স্ট্রিম লগ (/api/civic-stream)", "Live Server-Sent Events (SSE) Stream (/api/civic-stream)")}</span>
                <span className="text-[10px] font-mono" style={{ color: sseConnected ? "var(--primary-green)" : "var(--text-muted)" }}>
                  {sseConnected ? "STREAMING" : "CONNECTING"}
                </span>
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto font-mono text-[11px]">
                {sseFrames.length === 0 ? (
                  <p style={{ color: "var(--text-muted)" }}>{t("স্ট্রিম ফ্রেমের জন্য অপেক্ষা করছে...", "Waiting for live SSE frames...")}</p>
                ) : (
                  sseFrames.map((f) => (
                    <div key={f.id} className="truncate" style={{ color: "var(--text-muted)" }}>
                      <span className="font-bold" style={{ color: "var(--primary-green)" }}>[{f.event}]</span> {f.summary}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Open Data 7-Format Converter */}
      {activeTab === "opendata" && (
        <div className="rounded-2xl p-5 border shadow-sm space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <select
                value={dataset}
                onChange={(e) => {
                  const nextDs = e.target.value;
                  setDataset(nextDs);
                  if (format === "geojson" && nextDs !== "transport") setFormat("json");
                }}
                aria-label="Dataset"
                className="px-3 py-2 rounded-xl border text-xs font-bold outline-none"
                style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-main)" }}
              >
                <option value="services">{t("নাগরিক সেবা নির্দেশিকা", "Citizen Services")}</option>
                <option value="fees">{t("সরকারি ফি ও এ-চালান", "Official Fees & A-Challan")}</option>
                <option value="bazaar">{t("বাজার দর ও Z-Score অ্যানোমালি", "Bazaar Prices & Anomalies")}</option>
                <option value="transport">{t("পরিবহন রুট ও স্টেশন", "Transport Routes (GeoJSON capable)")}</option>
                <option value="portals">{t("অফিশিয়াল .gov.bd পোর্টাল", "Official .gov.bd Portals")}</option>
                <option value="notices">{t("যাচাইকৃত বিজ্ঞপ্তি (RSS)", "Verified Civic Notices")}</option>
              </select>

              <select
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                aria-label="Format"
                className="px-3 py-2 rounded-xl border text-xs font-bold outline-none"
                style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-main)" }}
              >
                <option value="json">JSON</option>
                <option value="csv">CSV</option>
                <option value="jsonl">JSONL (NDJSON)</option>
                <option value="yaml">YAML</option>
                <option value="xml">XML</option>
                <option value="markdown">Markdown Table</option>
                {dataset === "transport" && <option value="geojson">GeoJSON</option>}
              </select>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(openDataPreview);
                  setCopiedPreview(true);
                  setTimeout(() => setCopiedPreview(false), 1800);
                }}
                className="px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1"
                style={{ borderColor: "var(--border-color)", color: "var(--text-main)" }}
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedPreview ? t("কপি হয়েছে", "Copied") : t("কপি", "Copy")}
              </button>
              <a
                href={`/api/v1/open-data?dataset=${encodeURIComponent(dataset)}&format=${encodeURIComponent(format)}&download=1`}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white inline-flex items-center gap-1"
                style={{ backgroundColor: "var(--primary-green)" }}
              >
                <Download className="w-3.5 h-3.5" />
                {t("ডাউনলোড", "Download")}
              </a>
            </div>
          </div>

          <pre className="p-4 rounded-xl border text-[11px] font-mono overflow-auto max-h-80 leading-relaxed" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-main)" }}>
            {loadingOpenData ? "Loading formatted dataset..." : openDataPreview}
          </pre>
        </div>
      )}

      {/* TAB 3: MCP Server Playground */}
      {activeTab === "mcp" && (
        <div className="rounded-2xl p-5 border shadow-sm space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: "var(--text-main)" }}>
                <Terminal className="w-4 h-4" style={{ color: "var(--primary-green)" }} />
                {t("Model Context Protocol (MCP) JSON-RPC 2.0 সার্ভার (/api/mcp)", "Model Context Protocol (MCP) JSON-RPC 2.0 Server (/api/mcp)")}
              </h3>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                {t("যেকোনো AI এজেন্ট থেকে জনগণের নাগরিক সেবা, ফি, রুট ও বাজার ডেটা সরাসরি টুল হিসেবে কল করুন।", "Invoke Jonogon's civic tools via standard MCP JSON-RPC 2.0 directly from this console.")}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              <label className="block text-xs font-semibold" style={{ color: "var(--text-main)" }}>
                {t("MCP টুল নির্বাচন করুন", "Select MCP Tool")}
              </label>
              <select
                value={mcpTool}
                onChange={(e) => {
                  const tool = e.target.value;
                  setMcpTool(tool);
                  setMcpArgsText(MCP_SAMPLE_ARGS[tool] ?? "{}");
                }}
                className="w-full px-3 py-2 rounded-xl border text-xs font-bold outline-none"
                style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-main)" }}
              >
                {Object.keys(MCP_SAMPLE_ARGS).map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>

              <label className="block text-xs font-semibold" style={{ color: "var(--text-main)" }}>
                {t("JSON আর্গুমেন্ট", "JSON Arguments")}
              </label>
              <textarea
                rows={5}
                value={mcpArgsText}
                onChange={(e) => setMcpArgsText(e.target.value)}
                className="w-full p-3 rounded-xl border font-mono text-xs outline-none"
                style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-main)" }}
              />
              <button
                type="button"
                onClick={() => void executeMcpCall()}
                disabled={runningMcp}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5"
                style={{ backgroundColor: "var(--primary-green)" }}
              >
                {runningMcp ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{t("MCP টুল চালান", "Execute tools/call")}</span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold" style={{ color: "var(--text-main)" }}>
                {t("JSON-RPC 2.0 ফলাফল", "JSON-RPC 2.0 Response")}
              </div>
              <pre className="p-3 rounded-xl border font-mono text-[11px] overflow-auto h-64" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-main)" }}>
                {mcpResponse || t("ফলাফল দেখতে 'MCP টুল চালান' ক্লিক করুন।", "Click 'Execute tools/call' to test the live MCP server.")}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Signed Webhooks & OpenAPI */}
      {activeTab === "webhooks" && (
        <div className="rounded-2xl p-5 border shadow-sm space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}>
          <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: "var(--text-main)" }}>
            <Webhook className="w-4 h-4" style={{ color: "var(--primary-green)" }} />
            {t("HMAC-SHA256 স্বাক্ষরিত আউটবাউন্ড ওয়েবহুক ডিসপ্যাচার", "HMAC-SHA256 Signed Outbound Webhook Tester")}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={webhookEvent}
              onChange={(e) => setWebhookEvent(e.target.value as typeof webhookEvent)}
              className="px-3 py-2 rounded-xl border text-xs font-semibold outline-none"
              style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-main)" }}
            >
              <option value="bazaar.anomaly">bazaar.anomaly</option>
              <option value="civic.hazard.high">civic.hazard.high</option>
              <option value="portal.advisory">portal.advisory</option>
            </select>
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://example.org/webhook (optional if Dry Run)"
              className="px-3 py-2 rounded-xl border text-xs outline-none md:col-span-2"
              style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-main)" }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: "var(--text-main)" }}>
              <input type="checkbox" checked={webhookDryRun} onChange={(e) => setWebhookDryRun(e.target.checked)} />
              {t("ড্রাই-রান মোড (পেলোড ও HMAC সিগনেচার জেনারেট করুন)", "Dry-Run Mode (Generate signed payload without external POST)")}
            </label>
            <button
              type="button"
              onClick={() => void dispatchWebhook()}
              disabled={sendingWebhook}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5"
              style={{ backgroundColor: "var(--primary-green)" }}
            >
              {sendingWebhook ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{t("ওয়েবহুক পরীক্ষা করুন", "Dispatch Signed Webhook")}</span>
            </button>
          </div>
          {webhookOutput && (
            <pre className="p-3 rounded-xl border font-mono text-[11px] overflow-auto max-h-64" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-main)" }}>
              {webhookOutput}
            </pre>
          )}
        </div>
      )}

      {/* TAB 5: Observability & Automated Cron Sync */}
      {activeTab === "observability" && (
        <div className="rounded-2xl p-5 border shadow-sm space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: "var(--text-main)" }}>
                <ShieldCheck className="w-4 h-4" style={{ color: "var(--primary-green)" }} />
                {t("সিস্টেম অবজারভেবিলিটি, ক্যাশ ও গোপনীয়তা মেট্রিক্স", "System Observability, Cache & PII Governance Metrics")}
              </h3>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {observability?.cacheBackend ?? "In-Memory LRU TTL Store"} · Zod Runtime Validation Active
              </p>
            </div>
            <button
              type="button"
              onClick={() => void triggerCronSync()}
              disabled={runningCron}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5"
              style={{ backgroundColor: "var(--primary-green)" }}
            >
              {runningCron ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>{t("শিডিউলড সিঙ্ক চালান (/api/cron)", "Run Cron Health & Data Sync")}</span>
            </button>
          </div>

          {observability && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{t("ক্যাশ হিট রেট", "TTL Cache Hit Rate")}</div>
                <div className="text-lg font-extrabold" style={{ color: "var(--primary-green)" }}>{observability.hitRatePercent}%</div>
                <div className="text-[10px]" style={{ color: "var(--text-subtle)" }}>{observability.hits} hits / {observability.misses} misses</div>
              </div>
              <div className="p-3 rounded-xl border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{t("স্বয়ংক্রিয় PII মাস্কিং", "PII Redactions")}</div>
                <div className="text-lg font-extrabold" style={{ color: "var(--text-main)" }}>{observability.piiRedactionsTotal}</div>
                <div className="text-[10px]" style={{ color: "var(--text-subtle)" }}>{t("NID/ফোন/পাসপোর্ট সুরক্ষা", "NID/Phone/Passport protected")}</div>
              </div>
              <div className="p-3 rounded-xl border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{t("RAG অনুসন্ধান", "Hybrid RAG Queries")}</div>
                <div className="text-lg font-extrabold" style={{ color: "var(--text-main)" }}>{observability.ragQueriesTotal}</div>
                <div className="text-[10px]" style={{ color: "var(--text-subtle)" }}>BM25 + Dense Vector</div>
              </div>
              <div className="p-3 rounded-xl border" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{t("পোর্টাল যাচাই", "Live Portal Checks")}</div>
                <div className="text-lg font-extrabold" style={{ color: "var(--text-main)" }}>{observability.portalChecksTotal}</div>
                <div className="text-[10px]" style={{ color: "var(--text-subtle)" }}>.gov.bd SSRF-safe probe</div>
              </div>
            </div>
          )}

          {cronResult && (
            <div className="space-y-1.5">
              <div className="text-xs font-bold inline-flex items-center gap-1" style={{ color: "var(--primary-green)" }}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t("সিঙ্ক সম্পন্ন হয়েছে:", "Sync Result:")}
              </div>
              <pre className="p-3 rounded-xl border font-mono text-[11px] overflow-auto max-h-60" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-main)" }}>
                {cronResult}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
