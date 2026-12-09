import type { KategoriBayar, KelompokMetodeBayar, MetodeBayar } from "@/types";

// Katalog metode pembayaran mengikuti pilihan di aplikasi pelanggan, dikelompokkan per kategori.
export const metodeBayar: KelompokMetodeBayar[] = [
  {
    kategori: "E-Wallet / Instant",
    ringkas: "E-Wallet",
    metode: [
      { id: "qris", nama: "QRIS (GoPay, OVO, ShopeePay, Dana)", singkat: "QRIS", deskripsi: "Scan QR dengan e-wallet pilihan pelanggan", aktif: true },
      { id: "gopay", nama: "GoPay", singkat: "GoPay", deskripsi: "Bayar langsung dari aplikasi GoPay", aktif: true },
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

/** Nama lama yang mungkin masih tersimpan di pesanan lama, dibaca sama persis dengan nama barunya. */
const ALIAS_METODE: Record<string, string> = { "GoPay Auto-deduct": "GoPay" };

/** Nama singkat metode yang baku, mis. "GoPay Auto-deduct" (pesanan lama) → "GoPay". */
export const metodeBaku = (singkat: string) => ALIAS_METODE[singkat] ?? singkat;

/** Bayar tunai di tempat; selain COD dibayar online lewat Midtrans. */
export const isCod = (singkat: string) => singkat === "COD";

export const cariMetode = (singkat: string): { kategori: KategoriBayar; metode: MetodeBayar } | undefined => {
  const baku = metodeBaku(singkat);
  for (const g of metodeBayar) {
    const metode = g.metode.find((m) => m.singkat === baku);
    if (metode) return { kategori: g.kategori, metode };
  }
};

export const kategoriDari = (singkat: string): KategoriBayar | undefined => cariMetode(singkat)?.kategori;

/** payment_type Midtrans → nama yang mudah dipahami pedagang. */
const LABEL_JENIS_BAYAR: Record<string, string> = { bank_transfer: "Virtual Account", echannel: "Mandiri Bill", qris: "QRIS", gopay: "GoPay" };

/** Label jenis pembayaran dari Midtrans; jenis yang belum dikenal ditampilkan apa adanya. */
export const labelJenisBayar = (jenis: string) => LABEL_JENIS_BAYAR[jenis] ?? jenis;
