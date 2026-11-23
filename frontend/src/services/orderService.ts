import { toPesanan } from "@/lib/mappers/order";
import type { Pesanan, PesananDto } from "@/types";
import { ApiError } from "./api";
import { authRequest } from "./serverApi";

export interface HalamanPesanan {
  data: Pesanan[];
  meta: { page: number; limit: number; total: number; totalPages: number };
  counts: Record<"Baru" | "Diproses" | "Selesai" | "Dibatalkan", number>;
  tanggalTersedia: string[];
}

// Dipanggil dari Server Component. Untuk aksi dari browser (ubah status) lihat orderClient.ts.
export const orderService = {
  async getPage(): Promise<HalamanPesanan> {
    const res = await authRequest<Omit<HalamanPesanan, "data"> & { data: PesananDto[] }>("/orders?page=1&limit=8");
    return { ...res, data: res.data.map(toPesanan) };
  },

  async getAll(): Promise<Pesanan[]> {
    const res = await authRequest<{ data: PesananDto[] }>("/orders");
    return res.data.map(toPesanan);
  },

  async getRecent(limit = 3, status?: Pesanan["status"]): Promise<Pesanan[]> {
    const q = new URLSearchParams({ limit: String(limit) });
    if (status) q.set("status", status);
    const res = await authRequest<{ data: PesananDto[] }>(`/orders?${q}`);
    return res.data.map(toPesanan);
  },

  /** Jumlah pesanan yang masih menunggu diterima (status Baru); untuk angka di menu Pesanan. */
  async countBaru(): Promise<number> {
    const res = await authRequest<{ data: PesananDto[] }>("/orders?status=Baru&limit=200");
    return res.data.length;
  },

  /** @param id kode pesanan tanpa "#", mis. "ORD-1032" */
  async getById(id: string): Promise<Pesanan | undefined> {
    try {
      const res = await authRequest<{ data: PesananDto }>(`/orders/${encodeURIComponent(id)}`);
      return toPesanan(res.data);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return undefined;
      throw e;
    }
  },
};
