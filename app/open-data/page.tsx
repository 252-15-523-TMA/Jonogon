import { Suspense } from "react";
import JonogonApp from "../components/JonogonApp";

export default function OpenDataPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center" role="status" aria-label="Loading open data observatory">
          <span className="h-8 w-8 animate-spin rounded-full border-4 border-current border-r-transparent" />
        </main>
      }
    >
      <JonogonApp key="open-data" initialPage="open-data" />
    </Suspense>
  );
}
