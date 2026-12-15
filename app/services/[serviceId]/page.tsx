import JonogonApp from "../../components/JonogonApp";

export const instant = false;

export default async function CitizenServicePage({ params }: { params: Promise<{ serviceId: string }> }) {
  const { serviceId } = await params;
  return <JonogonApp key={serviceId} initialPage="citizen-service" initialServiceId={serviceId} />;
}
