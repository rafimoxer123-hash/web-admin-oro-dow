/** Kerangka halaman yang tampil sementara data dari backend dimuat (dipakai sebagai fallback Suspense). */
export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-[1160px] animate-pulse" aria-busy="true" aria-label="Memuat halaman">
      <div className="h-8 w-72 rounded-lg bg-line" />
      <div className="mt-3 h-4 w-96 max-w-full rounded bg-line/70" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 rounded-xl border border-line bg-white" />
        ))}
      </div>
      <div className="mt-6 h-96 rounded-xl border border-line bg-white" />
    </div>
  );
}
