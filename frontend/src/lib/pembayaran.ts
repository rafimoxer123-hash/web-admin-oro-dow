import { isCod } from "@/lib/paymentMethods";
import type { AlasanRefund, Pesanan, StatusPesanan } from "@/types";

/** Sama dengan pesan backend (409) saat pesanan online yang belum dibayar hendak diterima/diselesaikan. */
export const PESAN_BELUM_DIBAYAR = "Pesanan belum dibayar pembeli. Tunggu sampai status pembayaran Lunas.";

/** Sama dengan pesan backend (409) saat pesanan online yang sudah dibayar hendak ditolak. */
export const PESAN_SUDAH_DIBAYAR = "Pesanan sudah dibayar pembeli. Hubungi admin pasar untuk pembatalan dan pengembalian dana.";

/** Catatan untuk pesanan yang dibayar dua kali: pesanan tetap berjalan, kelebihannya dikembalikan admin pasar. */
export const PESAN_PEMBAYARAN_GANDA = "Terdeteksi pembayaran ganda. Kelebihan dana akan dikembalikan oleh admin pasar.";

/** Keterangan (title) tombol "Menunggu pembayaran" yang dimatikan. */
export const KETERANGAN_MENUNGGU_BAYAR = "Pesanan bisa diproses setelah pembeli membayar";

/** Sama dengan alasan backend saat kurir belum boleh dipanggil karena pesanan belum dibayar. */
export const ALASAN_KURIR_BELUM_BAYAR = "Pembeli belum menyelesaikan pembayaran.";

/**
 * Pesanan online (non-COD) yang masih berjalan tetapi belum dibayar: belum boleh diterima, diselesaikan,
 * atau dipanggilkan kurir. Hanya penjaga tampilan; backend tetap penentunya.
 */
export const menungguPembayaran = (o: Pick<Pesanan, "bisaDiproses" | "status">) => !o.bisaDiproses && (o.status === "Baru" || o.status === "Diproses");

/**
 * Pesanan online yang sudah dibayar (lunas dan tagihannya berhasil, sama dengan aturan backend): toko tidak bisa
 * menolaknya; pembatalan dan pengembalian dana lewat admin pasar.
 */
export const sudahDibayarOnline = (o: Pick<Pesanan, "metode" | "lunas" | "pembayaran">) =>
  !isCod(o.metode) && o.lunas && (o.pembayaran === null || o.pembayaran.status === "berhasil");

/**
 * Alasan refund dari data backend; null bila tidak perlu refund. Bila alasanRefund tidak dikirim (backend versi
 * lama) atau nilainya tidak dikenal, aturan cadangannya sama dengan backend: pesanan Dibatalkan berarti dana masuk
 * setelah batal, selain itu pembayaran ganda pada pesanan yang masih berjalan.
 */
export function alasanRefundDari(perluRefund: boolean, alasan: unknown, statusPesanan: StatusPesanan): AlasanRefund | null {
  if (!perluRefund) return null;
  if (alasan === "setelah_batal" || alasan === "pembayaran_ganda") return alasan;
  return statusPesanan === "Dibatalkan" ? "setelah_batal" : "pembayaran_ganda";
}

/** Alasan dana pembeli perlu dikembalikan untuk pesanan ini (lihat alasanRefundDari); null bila tidak perlu refund. */
export const alasanRefund = (o: Pick<Pesanan, "status" | "pembayaran">): AlasanRefund | null =>
  alasanRefundDari(Boolean(o.pembayaran?.perluRefund), o.pembayaran?.alasanRefund, o.status);
