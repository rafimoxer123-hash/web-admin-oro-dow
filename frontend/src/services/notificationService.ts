import { pengumuman } from "@/mocks/notifications";
import type { Notifikasi, NotifPesanan } from "@/types";
import { orderService } from "./orderService";

const JUDUL: Record<NotifPesanan["status"], { judul: string; badge?: string }> = {
  Baru: { judul: "Pesanan baru masuk", badge: "Baru" },
  Diproses: { judul: "Pesanan sedang diproses" },
  Selesai: { judul: "Pesanan telah selesai" },
  Dibatalkan: { judul: "Pesanan dibatalkan" },
};

export const notificationService = {
  /** Notifikasi pesanan dibuat dari pesanan nyata (terbaru dulu); pengumuman pengelola masih contoh. */
  async getAll(): Promise<Notifikasi[]> {
    const pesanan = (await orderService.getAll()).slice(0, 30);

    const dariPesanan: Notifikasi[] = pesanan.map((o) => {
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
        // Pesanan yang masih menunggu keputusan dianggap belum dibaca
        dibaca: o.status !== "Baru",
      };
    });

    return [...dariPesanan, ...pengumuman];
  },
};
