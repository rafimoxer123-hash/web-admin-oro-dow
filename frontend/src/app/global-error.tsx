"use client";

import "./globals.css";

// retry (bukan reset): mengambil ulang data server lalu merender ulang. reset hanya merender ulang data yang sama
// sehingga galat sementara (mis. backend sedang dimulai ulang) tidak bisa pulih tanpa memuat ulang halaman.
export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-page antialiased">
        <main className="mx-auto max-w-130 px-6 py-24 text-center">
          <h1 className="text-xl font-bold text-forest-950">Terjadi kesalahan</h1>
          <p className="mt-3 text-sm text-muted">Halaman tidak dapat ditampilkan. Silakan coba lagi.</p>
          <button
            onClick={() => retry()}
            className="mt-6 rounded-xl bg-forest-800 px-5 py-3 text-sm font-semibold text-white hover:bg-forest-900"
          >
            Coba lagi
          </button>
        </main>
      </body>
    </html>
  );
}
