import { connection } from "next/server";

export async function GET(request: Request) {
  await connection();
  const origin = new URL(request.url).origin;

  const spec = {
    openapi: "3.1.0",
    info: {
      title: "Jonogon (জনগণ) Civic Digital Public Infrastructure API",
      version: "2.4.0",
      description:
        "Open civic data, bilingual RAG assistant, MCP tool server, portal safety verifier, and live Bangladesh environmental telemetry APIs.",
    },
    servers: [{ url: origin }],
    paths: {
      "/api/v1/open-data": {
        get: {
          summary: "Export Jonogon public datasets in 7 formats",
          parameters: [
            {
              name: "dataset",
              in: "query",
              required: false,
              schema: { type: "string", enum: ["services", "fees", "bazaar", "transport", "portals", "notices"] },
            },
            {
              name: "format",
              in: "query",
              required: false,
              schema: { type: "string", enum: ["json", "csv", "jsonl", "yaml", "xml", "markdown", "geojson"] },
            },
            { name: "download", in: "query", required: false, schema: { type: "string", enum: ["0", "1"] } },
          ],
          responses: { "200": { description: "Formatted public civic dataset" } },
        },
      },
      "/api/mcp": {
        post: {
          summary: "Model Context Protocol (MCP) JSON-RPC 2.0 server",
          description: "Exposes Jonogon civic tools and resources to AI agents.",
          responses: { "200": { description: "JSON-RPC 2.0 MCP response" } },
        },
      },
      "/api/telemetry": {
        get: {
          summary: "Live Bangladesh weather, US AQI telemetry & system observability snapshot",
          responses: { "200": { description: "City telemetry and cache/PII metrics" } },
        },
      },
      "/api/civic-stream": {
        get: {
          summary: "Server-Sent Events (SSE) real-time civic telemetry & advisory stream",
          responses: { "200": { description: "text/event-stream feed" } },
        },
      },
      "/api/feed.xml": {
        get: {
          summary: "RSS 2.0 XML feed of verified Bangladesh civic notices",
          responses: { "200": { description: "application/rss+xml" } },
        },
      },
      "/api/citizen-chat": {
        post: {
          summary: "Bilingual RAG + PII-redacted citizen-service assistant",
          responses: { "200": { description: "Assistant reply with citations and PII redaction summary" } },
        },
      },
      "/api/citizen-transcribe": {
        post: {
          summary: "Whisper speech-to-text transcription for Bangla & English audio",
          responses: { "200": { description: "Transcribed query text" } },
        },
      },
      "/api/verify-portal": {
        post: {
          summary: "Verify .gov.bd domain legitimacy, HTTPS status, typosquatting & HTML metadata",
          responses: { "200": { description: "Portal verification report" } },
        },
      },
      "/api/fact-check": {
        post: {
          summary: "Evaluate viral claims against official circulars and AI evaluator",
          responses: { "200": { description: "Fact-check verdict & confidence" } },
        },
      },
      "/api/doc-check": {
        post: {
          summary: "Analyze document image/PDF/tabular quality metrics and readiness",
          responses: { "200": { description: "Document readiness report" } },
        },
      },
      "/api/webhooks/test": {
        post: {
          summary: "Dispatch an HMAC-SHA256 signed civic alert webhook payload",
          responses: { "200": { description: "Webhook delivery telemetry and signature" } },
        },
      },
      "/api/cron/sync-open-data": {
        get: {
          summary: "Scheduled open-data refresh and official portal health sync",
          responses: { "200": { description: "Sync summary" } },
        },
      },
    },
  };

  return Response.json(spec, { headers: { "Cache-Control": "no-store" } });
}
