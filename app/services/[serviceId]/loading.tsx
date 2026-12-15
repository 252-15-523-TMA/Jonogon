export default function LoadingService() {
  return (
    <main className="grid min-h-screen place-items-center" role="status" aria-label="Loading service">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-current border-r-transparent" />
    </main>
  );
}
