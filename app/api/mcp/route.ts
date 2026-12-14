import { z } from "zod";
import { TRANSPORT_ROUTES } from "@/app/transport-data";
import { computeZScoreAnomaly, forecastLinearTrend } from "@/lib/analytics-ml";
import {
  BAZAAR_COMMODITIES,
  DOCUMENT_GRAPH_EDGES,
  DOCUMENT_GRAPH_NODES,
  OFFICIAL_FEE_SCHEDULE,
  OFFICIAL_PORTALS,
} from "@/lib/civic-data";
import { retrieveCivicContext } from "@/lib/semantic-search";

const McpRpcSchema = z.object({
  jsonrpc: z.literal("2.0").default("2.0"),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().min(1),
  params: z.record(z.string(), z.unknown()).optional(),
});

const MCP_TOOLS = [
  {
    name: "search_citizen_services",
    description: "Hybrid semantic + BM25 search across Bangladesh citizen service guides and official .gov.bd portals.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query in English or Bangla (e.g. 'passport fee', 'birth registration')" },
        topK: { type: "number", description: "Number of results (1-5)" },
      },
      required: ["query"],
    },
  },
  {
    name: "calculate_government_fee",
    description: "Returns official Bangladesh government fee, processing SLA, and A-Challan deposit code.",
    inputSchema: {
      type: "object",
      properties: {
        serviceId: {
          type: "string",
          enum: OFFICIAL_FEE_SCHEDULE.map((f) => f.id),
        },
      },
    },
  },
  {
    name: "search_transport_routes",
    description: "Search Dhaka Metro Rail (MRT-6), Bangladesh Railway, Bus, and Launch routes and stations.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Route or station keyword (e.g. 'Motijheel', 'Cox', 'Chattogram')" },
      },
      required: ["query"],
    },
  },
  {
    name: "get_bazaar_anomalies",
    description: "Returns TCB vs retail market spreads, Z-score anomaly flags, and 7-day OLS linear price forecasts.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "resolve_document_dependencies",
    description: "Resolves prerequisite Bangladesh government documents required before applying for a target document.",
    inputSchema: {
      type: "object",
      properties: {
        targetId: {
          type: "string",
          enum: DOCUMENT_GRAPH_NODES.map((n) => n.id),
        },
      },
      required: ["targetId"],
    },
  },
];

const MCP_RESOURCES = [
  {
    uri: "jonogon://datasets/official-portals",
    name: "Official Bangladesh Government Portals Registry",
    mimeType: "application/json",
  },
  {
    uri: "jonogon://datasets/fee-schedule",
    name: "Official A-Challan & Government Fee Schedule",
    mimeType: "application/json",
  },
];

function resolvePrerequisites(targetId: string) {
  const visited = new Set<string>();
  const queue = [targetId];
  const edges: typeof DOCUMENT_GRAPH_EDGES = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const edge of DOCUMENT_GRAPH_EDGES) {
      if (edge.to === current) {
        edges.push(edge);
        queue.push(edge.from);
      }
    }
  }
  const nodes = DOCUMENT_GRAPH_NODES.filter((n) => visited.has(n.id)).sort((a, b) => a.tier - b.tier);
  return { targetId, orderedSteps: nodes, dependencies: edges };
}

export async function GET() {
  return Response.json({
    protocol: "Model Context Protocol (MCP) JSON-RPC 2.0",
    server: { name: "jonogon-civic-mcp", version: "1.0.0" },
    endpoint: "/api/mcp",
    tools: MCP_TOOLS.map((t) => t.name),
    resources: MCP_RESOURCES.map((r) => r.uri),
  });
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
  }

  const parsed = McpRpcSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid JSON-RPC request" } }, { status: 400 });
  }

  const { id = null, method, params = {} } = parsed.data;

  if (method === "initialize") {
    return Response.json({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        serverInfo: { name: "jonogon-civic-mcp", version: "1.0.0" },
        capabilities: { tools: {}, resources: {} },
      },
    });
  }

  if (method === "tools/list") {
    return Response.json({ jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } });
  }

  if (method === "resources/list") {
    return Response.json({ jsonrpc: "2.0", id, result: { resources: MCP_RESOURCES } });
  }

  if (method === "resources/read") {
    const uri = typeof params.uri === "string" ? params.uri : "";
    if (uri === "jonogon://datasets/official-portals") {
      return Response.json({
        jsonrpc: "2.0",
        id,
        result: { contents: [{ uri, mimeType: "application/json", text: JSON.stringify(OFFICIAL_PORTALS, null, 2) }] },
      });
    }
    if (uri === "jonogon://datasets/fee-schedule") {
      return Response.json({
        jsonrpc: "2.0",
        id,
        result: { contents: [{ uri, mimeType: "application/json", text: JSON.stringify(OFFICIAL_FEE_SCHEDULE, null, 2) }] },
      });
    }
    return Response.json({ jsonrpc: "2.0", id, error: { code: -32602, message: "Resource not found" } }, { status: 404 });
  }

  if (method === "tools/call") {
    const toolName = typeof params.name === "string" ? params.name : "";
    const args = (params.arguments && typeof params.arguments === "object" ? params.arguments : {}) as Record<string, unknown>;

    let payload: unknown = null;

    if (toolName === "search_citizen_services") {
      const q = typeof args.query === "string" ? args.query : "";
      const topK = typeof args.topK === "number" ? Math.min(5, Math.max(1, args.topK)) : 3;
      payload = await retrieveCivicContext(q, topK);
    } else if (toolName === "calculate_government_fee") {
      const sid = typeof args.serviceId === "string" ? args.serviceId : "";
      payload = sid ? OFFICIAL_FEE_SCHEDULE.find((f) => f.id === sid) ?? OFFICIAL_FEE_SCHEDULE : OFFICIAL_FEE_SCHEDULE;
    } else if (toolName === "search_transport_routes") {
      const q = (typeof args.query === "string" ? args.query : "").toLowerCase();
      payload = TRANSPORT_ROUTES.filter(
        (r) =>
          !q ||
          r.titleEn.toLowerCase().includes(q) ||
          r.titleBn.toLowerCase().includes(q) ||
          r.stations.some((s) => s.nameEn.toLowerCase().includes(q) || s.nameBn.toLowerCase().includes(q))
      ).map((r) => ({
        id: r.id,
        type: r.type,
        titleEn: r.titleEn,
        titleBn: r.titleBn,
        distanceKm: r.distanceKm,
        durationEn: r.durationEn,
        fareBreakdown: r.fareBreakdown,
        stations: r.stations.map((s) => s.nameEn),
      }));
    } else if (toolName === "get_bazaar_anomalies") {
      payload = BAZAAR_COMMODITIES.map((c) => ({
        id: c.id,
        itemEn: c.itemEn,
        tcbPriceBdt: c.tcbPrice,
        marketPriceBdt: c.marketPrice,
        spreadBdt: c.marketPrice - c.tcbPrice,
        anomaly: computeZScoreAnomaly(c.history14d, c.marketPrice),
        forecast7d: forecastLinearTrend(c.history14d, 7),
      }));
    } else if (toolName === "resolve_document_dependencies") {
      const targetId = typeof args.targetId === "string" ? args.targetId : "epassport";
      payload = resolvePrerequisites(targetId);
    } else {
      return Response.json({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${toolName}` } }, { status: 404 });
    }

    return Response.json({
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
        structuredContent: payload,
      },
    });
  }

  return Response.json({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } }, { status: 404 });
}
