"use client";

import { btn } from "@/components/ui";

// retry (bukan reset): mengambil ulang data server lalu merender ulang, agar "Coba lagi" pulih setelah backend menyala lagi
export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div className="mx-auto max-w-[520px] py-24 text-center">
      <h1 className="text-xl font-bold text-forest-950">Data tidak dapat dimuat</h1>
      <p className="mt-3 text-sm text-muted">Pastikan server backend dan MySQL menyala, lalu coba lagi.</p>
      {process.env.NODE_ENV !== "production" && <p className="mt-3 rounded-lg bg-danger-50 px-4 py-3 text-xs text-danger">{error.message}</p>}
      <button onClick={() => retry()} className={`${btn.primary} mt-6`}>
        Coba lagi
      </button>
    </div>
  );
}
