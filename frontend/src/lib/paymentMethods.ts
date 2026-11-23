import type { KategoriBayar, KelompokMetodeBayar, MetodeBayar } from "@/types";

// Katalog metode pembayaran mengikuti pilihan di aplikasi pelanggan, dikelompokkan per kategori.
export const metodeBayar: KelompokMetodeBayar[] = [
  {
    kategori: "E-Wallet / Instant",
    ringkas: "E-Wallet",
    metode: [
      { id: "qris", nama: "QRIS (GoPay, OVO, ShopeePay, Dana)", singkat: "QRIS", deskripsi: "Scan QR dengan e-wallet pilihan pelanggan", aktif: true },
      { id: "gopay", nama: "GoPay Auto-deduct", singkat: "GoPay Auto-deduct", deskripsi: "Bayar langsung dari saldo GoPay", aktif: true },
    ],
  },
  {
    kategori: "Transfer Bank (Virtual Account)",
    ringkas: "Transfer Bank",
    metode: [
      { id: "bca", nama: "BCA Virtual Account", singkat: "BCA VA", deskripsi: "Transfer melalui nomor virtual account BCA", aktif: true },
      { id: "mandiri", nama: "Mandiri Virtual Account", singkat: "Mandiri VA", deskripsi: "Transfer melalui nomor virtual account Mandiri", aktif: true },
      { id: "bri", nama: "BRI Virtual Account", singkat: "BRI VA", deskripsi: "Transfer melalui nomor virtual account BRI", aktif: true },
    ],
  },
  {
    kategori: "Tunai (COD)",
    ringkas: "Tunai",
    metode: [{ id: "cod", nama: "Bayar di Tempat (COD)", singkat: "COD", deskripsi: "Bayar tunai saat pesanan tiba", aktif: true }],
  },
];

export const semuaKategoriBayar: KategoriBayar[] = metodeBayar.map((k) => k.kategori);

export const kategoriDari = (singkat: string): KategoriBayar | undefined => metodeBayar.find((k) => k.metode.some((m) => m.singkat === singkat))?.kategori;

export const cariMetode = (singkat: string): { kategori: KategoriBayar; metode: MetodeBayar } | undefined => {
  for (const g of metodeBayar) {
    const metode = g.metode.find((m) => m.singkat === singkat);
    if (metode) return { kategori: g.kategori, metode };
  }
};
