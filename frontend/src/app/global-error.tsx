"use client";

import "./globals.css";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-page antialiased">
        <main className="mx-auto max-w-130 px-6 py-24 text-center">
          <h1 className="text-xl font-bold text-forest-950">Terjadi kesalahan</h1>
          <p className="mt-3 text-sm text-muted">Halaman tidak dapat ditampilkan. Silakan coba lagi.</p>
          <button
            onClick={reset}
            className="mt-6 rounded-xl bg-forest-800 px-5 py-3 text-sm font-semibold text-white hover:bg-forest-900"
          >
            Coba lagi
          </button>
        </main>
      </body>
    </html>
  );
}
