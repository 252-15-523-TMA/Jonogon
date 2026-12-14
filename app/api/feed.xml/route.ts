import { connection } from "next/server";
import { VERIFIED_CIVIC_NOTICES } from "@/lib/civic-data";

function xmlEscape(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET(request: Request) {
  await connection();
  const origin = new URL(request.url).origin;

  const itemsXml = VERIFIED_CIVIC_NOTICES.map(
    (notice) => `    <item>
      <title>${xmlEscape(notice.titleEn)} (${xmlEscape(notice.titleBn)})</title>
      <link>${xmlEscape(notice.sourceUrl)}</link>
      <guid isPermaLink="false">jonogon-${xmlEscape(notice.id)}</guid>
      <pubDate>${new Date(notice.publishedAt).toUTCString()}</pubDate>
      <category>${xmlEscape(notice.category)}</category>
      <description>${xmlEscape(notice.summaryEn)} | ${xmlEscape(notice.summaryBn)}</description>
    </item>`
  ).join("\n");

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Jonogon (জনগণ) Civic Advisories &amp; Public Service Feed</title>
    <link>${xmlEscape(origin)}</link>
    <atom:link href="${xmlEscape(origin)}/api/feed.xml" rel="self" type="application/rss+xml" />
    <description>Official public-service advisories, TCB essential price alerts, and transport notices for Bangladesh citizens.</description>
    <language>bn-BD</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${itemsXml}
  </channel>
</rss>`;

  return new Response(rss, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
