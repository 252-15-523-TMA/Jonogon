"use client";

import { useMemo, useState } from "react";
import { ArrowRight, ExternalLink, GitBranch, ShieldCheck } from "lucide-react";
import { DOCUMENT_GRAPH_EDGES, DOCUMENT_GRAPH_NODES } from "@/lib/civic-data";

const NODE_POSITIONS: Record<string, { x: number; y: number }> = {
  "parents-nid": { x: 95, y: 70 },
  "birth-cert": { x: 95, y: 195 },
  nid: { x: 315, y: 132 },
  "sim-bio": { x: 540, y: 65 },
  epassport: { x: 540, y: 200 },
  etin: { x: 775, y: 45 },
  driving: { x: 775, y: 112 },
  mutation: { x: 775, y: 179 },
  pcc: { x: 775, y: 245 },
};

export default function DocumentGraphView({ lang }: { lang: "bn" | "en" }) {
  const t = (bn: string, en: string) => (lang === "bn" ? bn : en);
  const [targetId, setTargetId] = useState("epassport");

  const resolved = useMemo(() => {
    const visited = new Set<string>();
    const queue = [targetId];
    const activeEdges: typeof DOCUMENT_GRAPH_EDGES = [];
    const activeEdgeKeys = new Set<string>();

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);
      for (const edge of DOCUMENT_GRAPH_EDGES) {
        if (edge.to === current) {
          activeEdges.push(edge);
          activeEdgeKeys.add(`${edge.from}->${edge.to}`);
          queue.push(edge.from);
        }
      }
    }

    const orderedNodes = DOCUMENT_GRAPH_NODES.filter((node) => visited.has(node.id)).sort(
      (a, b) => a.tier - b.tier
    );
    return { orderedNodes, activeEdges, visited, activeEdgeKeys };
  }, [targetId]);

  const targetNode = DOCUMENT_GRAPH_NODES.find((n) => n.id === targetId) ?? DOCUMENT_GRAPH_NODES[0];

  return (
    <section
      className="rounded-3xl p-5 sm:p-6 border shadow-sm space-y-5"
      style={{ backgroundColor: "var(--surface)", borderColor: "var(--border-color)" }}
      aria-labelledby="doc-graph-heading"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b pb-4" style={{ borderColor: "var(--border-color)" }}>
        <div>
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold mb-1.5"
            style={{ backgroundColor: "var(--primary-green-light)", color: "var(--primary-green)" }}
          >
            <GitBranch className="w-3.5 h-3.5" />
            {t("ইন্টারঅ্যাক্টিভ নথি নির্ভরতা গ্রাফ (Knowledge Graph)", "Interactive Document Dependency Knowledge Graph")}
          </span>
          <h3 id="doc-graph-heading" className="text-lg font-bold" style={{ color: "var(--text-main)" }}>
            {t("কোন নথির আগে কোন নথি লাগবে তা গ্রাফে দেখুন", "Click Any Target Document to Trace Prerequisites")}
          </h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
            {t(
              "গ্রাফের যেকোনো নোডে ক্লিক করুন অথবা ড্রপডাউন থেকে লক্ষ্য নথি বেছে নিন—পূর্বশর্ত পথ স্বয়ংক্রিয়ভাবে হাইলাইট হবে।",
              "Click any node in the graph or choose a target document to highlight its exact dependency chain."
            )}
          </p>
        </div>

        <select
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
          aria-label={t("লক্ষ্য নথি নির্বাচন করুন", "Select target document")}
          className="px-3 py-2 rounded-xl border text-xs font-bold outline-none"
          style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-main)" }}
        >
          {DOCUMENT_GRAPH_NODES.filter((n) => n.tier >= 2).map((node) => (
            <option key={node.id} value={node.id}>
              {t(node.labelBn, node.labelEn)}
            </option>
          ))}
        </select>
      </div>

      {/* Visual Interactive SVG Knowledge Graph */}
      <div className="rounded-2xl border p-3 overflow-x-auto" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)" }}>
        <svg
          viewBox="0 0 900 285"
          className="w-full min-w-[680px] h-auto select-none"
          role="img"
          aria-label={t("বাংলাদেশ নাগরিক নথি নির্ভরতা গ্রাফ", "Bangladesh citizen document dependency graph")}
        >
          <defs>
            <marker id="arrow-muted" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#94A3B8" opacity="0.55" />
            </marker>
            <marker id="arrow-active" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#006A4E" />
            </marker>
          </defs>

          {/* Tier Column Headers */}
          {[
            { x: 95, label: t("ধাপ ১: মূল উৎস", "Tier 1: Foundation") },
            { x: 315, label: t("ধাপ ২: নাগরিক আইডি", "Tier 2: Core Identity") },
            { x: 540, label: t("ধাপ ৩: যাচাই ও ভ্রমণ", "Tier 3: Auth & Travel") },
            { x: 775, label: t("ধাপ ৪: বিশেষায়িত সেবা", "Tier 4: Specialized") },
          ].map((col) => (
            <text
              key={col.x}
              x={col.x}
              y={18}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="currentColor"
              opacity="0.55"
            >
              {col.label}
            </text>
          ))}

          {/* Directed Edges */}
          {DOCUMENT_GRAPH_EDGES.map((edge) => {
            const p1 = NODE_POSITIONS[edge.from];
            const p2 = NODE_POSITIONS[edge.to];
            if (!p1 || !p2) return null;
            const isActive = resolved.activeEdgeKeys.has(`${edge.from}->${edge.to}`);
            const x1 = p1.x + 76;
            const y1 = p1.y;
            const x2 = p2.x - 80;
            const y2 = p2.y;
            const cx = (x1 + x2) / 2;
            const d = `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`;
            return (
              <path
                key={`${edge.from}-${edge.to}`}
                d={d}
                fill="none"
                stroke={isActive ? "#006A4E" : "#94A3B8"}
                strokeWidth={isActive ? 2.6 : 1.3}
                strokeOpacity={isActive ? 1 : 0.35}
                strokeDasharray={isActive ? undefined : "4 4"}
                markerEnd={isActive ? "url(#arrow-active)" : "url(#arrow-muted)"}
              />
            );
          })}

          {/* Interactive Graph Nodes */}
          {DOCUMENT_GRAPH_NODES.map((node) => {
            const pos = NODE_POSITIONS[node.id];
            if (!pos) return null;
            const isTarget = node.id === targetId;
            const isActive = resolved.visited.has(node.id);
            const title = (lang === "bn" ? node.labelBn : node.labelEn).split(" (")[0];
            const agency = (lang === "bn" ? node.agencyBn : node.agencyEn).split(" (")[0];

            return (
              <g
                key={node.id}
                transform={`translate(${pos.x - 76}, ${pos.y - 24})`}
                onClick={() => setTargetId(node.id)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setTargetId(node.id);
                  }
                }}
              >
                <rect
                  width="152"
                  height="48"
                  rx="11"
                  fill={isTarget ? "#006A4E" : isActive ? "var(--primary-green-light)" : "var(--surface)"}
                  stroke={isTarget ? "#006A4E" : isActive ? "#006A4E" : "var(--border-color)"}
                  strokeWidth={isTarget ? 2.2 : isActive ? 1.8 : 1.1}
                  opacity={isActive ? 1 : 0.68}
                />
                <text
                  x="76"
                  y="20"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill={isTarget ? "#FFFFFF" : "var(--text-main)"}
                >
                  {title.length > 22 ? `${title.slice(0, 21)}…` : title}
                </text>
                <text
                  x="76"
                  y="36"
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="500"
                  fill={isTarget ? "#D1FAE5" : "var(--text-muted)"}
                >
                  {agency.length > 24 ? `${agency.slice(0, 23)}…` : agency}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Ordered Prerequisite Chain */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {resolved.orderedNodes.map((node, index) => {
          const isTarget = node.id === targetId;
          const outgoingEdges = resolved.activeEdges.filter((e) => e.from === node.id);
          return (
            <div
              key={node.id}
              className="rounded-xl border p-4 flex flex-col justify-between relative transition-all"
              style={{
                backgroundColor: isTarget ? "var(--primary-green-light)" : "var(--background)",
                borderColor: isTarget ? "var(--primary-green)" : "var(--border-color)",
              }}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span
                    className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: isTarget ? "var(--primary-green)" : "var(--surface)",
                      color: isTarget ? "#ffffff" : "var(--primary-green)",
                    }}
                  >
                    {isTarget ? t("লক্ষ্য নথি", "Target") : t(`ধাপ ${index + 1}`, `Step ${index + 1}`)}
                  </span>
                  <span className="text-[10px] font-medium" style={{ color: "var(--text-muted)" }}>
                    {t(node.timeEstimateBn, node.timeEstimateEn)}
                  </span>
                </div>
                <h4 className="text-xs sm:text-sm font-bold" style={{ color: "var(--text-main)" }}>
                  {t(node.labelBn, node.labelEn)}
                </h4>
                <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
                  {t(node.agencyBn, node.agencyEn)}
                </p>
                {outgoingEdges.length > 0 && (
                  <p className="text-[10px] mt-2 pt-2 border-t leading-relaxed" style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
                    {t(outgoingEdges[0].requirementBn, outgoingEdges[0].requirementEn)}
                  </p>
                )}
              </div>

              <a
                href={node.portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold hover:underline"
                style={{ color: "var(--primary-green)" }}
              >
                <span>{t("অফিশিয়াল পোর্টাল", "Official Portal")}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          );
        })}
      </div>

      <div className="p-3 rounded-xl border text-xs flex items-center gap-2" style={{ backgroundColor: "var(--background)", borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
        <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: "var(--primary-green)" }} />
        <span>
          {t(
            `${targetNode.labelBn} আবেদনের আগে উপরের ${Math.max(0, resolved.orderedNodes.length - 1)}টি পূর্বশর্ত নথির তথ্য হুবহু মিল আছে কি না যাচাই করুন।`,
            `Before applying for ${targetNode.labelEn}, ensure names and dates match identically across all ${Math.max(0, resolved.orderedNodes.length - 1)} prerequisite record(s).`
          )}
        </span>
        <ArrowRight className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
      </div>
    </section>
  );
}
