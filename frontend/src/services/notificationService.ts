import { JUMLAH_NOTIF_PESANAN, keNotifPesanan } from "@/lib/mappers/notification";
import { pengumuman } from "@/mocks/notifications";
import type { Notifikasi } from "@/types";
import { orderService } from "./orderService";

export const notificationService = {
  /**
   * Notifikasi pesanan dibuat dari pesanan nyata (terbaru dulu; hanya yang tampil yang diambil dari backend);
   * pengumuman pengelola masih contoh.
   */
  async getAll(): Promise<Notifikasi[]> {
    const pesanan = await orderService.getRecent(JUMLAH_NOTIF_PESANAN);
    return [...pesanan.map(keNotifPesanan), ...pengumuman];
  },
};
