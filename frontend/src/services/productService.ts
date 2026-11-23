import { urlFoto } from "@/lib/media";
import type { Produk, StatistikProduk } from "@/types";
import { authRequest } from "./serverApi";

export interface HalamanProduk {
  data: Produk[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

// Dipanggil dari Server Component. Untuk aksi dari browser (aktif/nonaktif) lihat productClient.ts.
export const productService = {
  async getPage(options: { page: number; limit: number }): Promise<HalamanProduk> {
    const query = new URLSearchParams({ page: String(options.page), limit: String(options.limit) });
    const res = await authRequest<HalamanProduk>(`/products?${query}`);
    return { ...res, data: res.data.map((p) => ({ ...p, foto: urlFoto(p.foto) })) };
  },

  async getAll(): Promise<Produk[]> {
    const res = await authRequest<{ data: Produk[] }>("/products");
    return res.data.map((p) => ({ ...p, foto: urlFoto(p.foto) }));
  },

  async getStats(): Promise<StatistikProduk> {
    const res = await authRequest<{ data: StatistikProduk }>("/products/stats");
    return res.data;
  },
};
