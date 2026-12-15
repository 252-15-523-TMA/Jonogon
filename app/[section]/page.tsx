import { notFound } from "next/navigation";
import JonogonApp, { type JonogonPage } from "../components/JonogonApp";

export const instant = false;

const publicPages = new Set<JonogonPage>([
  "transport-info",
  "civic-signal",
  "bazaar-watch",
  "safe-report",
  "rumor-buster",
  "nrb-gateway",
  "fee-calculator",
  "doc-checker",
  "scam-detector",
  "volunteer-grid",
  "govcopilot",
  "login",
  "signup",
  "chat",
  "profile",
  "feedback",
  "notifications",
  "government-complaint",
  "marriage-divorce",
  "lost-document",
  "document-mismatch",
  "rejection-explainer",
  "document-graph",
  "open-data",
]);

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!publicPages.has(section as JonogonPage)) notFound();
  return <JonogonApp key={section} initialPage={section as JonogonPage} />;
}
