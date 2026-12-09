import { alasanRefund } from "@/lib/pembayaran";
import type { Notifikasi, NotifPesanan, Pesanan } from "@/types";

/** Jumlah pesanan terbaru yang tampil di Notifikasi (GET /orders?limit=…, terbaru dulu). */
export const JUMLAH_NOTIF_PESANAN = 30;

const JUDUL: Record<NotifPesanan["status"], { judul: string; badge?: string }> = {
  Baru: { judul: "Pesanan baru masuk", badge: "Baru" },
  Diproses: { judul: "Pesanan sedang diproses" },
  Selesai: { judul: "Pesanan telah selesai" },
  Dibatalkan: { judul: "Pesanan dibatalkan" },
};

/**
 * Pesanan (hasil toPesanan) menjadi kartu notifikasi "Pesanan Masuk". Dipakai di server (notificationService) dan di
 * browser (pemeriksaan berkala di useNotifications), jadi keduanya selalu menghasilkan data yang sama.
 */
export function keNotifPesanan(o: Pesanan): NotifPesanan {
  const rincian = o.rincian ?? [];
  const sisa = rincian.length - 1;
  return {
    id: Number(o.id.replace(/\D/g, "")),
    jenis: "Pesanan Masuk",
    ...JUDUL[o.status],
    waktu: `${o.waktu} · ${o.tanggal}`,
    menu: rincian.length === 0 ? o.items : `${rincian[0].nama}${sisa > 0 ? ` +${sisa} lainnya` : ""}`,
    pemesan: o.pembeli,
    kode: o.id,
    porsi: rincian.reduce((s, i) => s + i.qty, 0),
    total: o.total,
    status: o.status,
    alamat: o.alamat ?? null,
    metode: o.metode,
    lunas: o.lunas,
    bisaDiproses: o.bisaDiproses,
    // Sudah dipetakan toPesanan: alasanRefund terisi (cadangan dari status pesanan bila backend belum mengirimnya)
    pembayaran: o.pembayaran,
    // Pesanan yang masih menunggu keputusan dianggap belum dibaca
    dibaca: o.status !== "Baru",
  };
}

/**
 * Sidik keadaan kartu pesanan di daftar: urutan kode, status, dan data bayar yang menentukan lencana, catatan, dan
 * tombolnya. Dipakai untuk mendeteksi perubahan di server tanpa memuat ulang halaman. Teks waktu tidak ikut, jadi
 * sidik dari data server dan dari browser sama selama keadaannya sama.
 */
export function tandaNotifPesanan(daftar: readonly Notifikasi[]): string {
  return JSON.stringify(
    daftar.flatMap((n) => (n.jenis === "Pesanan Masuk" ? [[n.kode, n.status, n.lunas, n.bisaDiproses, n.metode, n.pembayaran?.status ?? null, alasanRefund(n)]] : [])),
  );
}
