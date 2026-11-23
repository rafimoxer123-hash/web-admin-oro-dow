import type { AcuanHarga } from "@/types";
import { request } from "./api";

// Dipanggil dari browser (hook). Lewat route handler Next karena token ada di cookie httpOnly.
export const priceClient = {
  /** Rentang harga wajar; null bila gagal (petunjuk bersifat tambahan, server tetap memeriksa saat menyimpan). */
  async cari(nama: string, kategori: string): Promise<AcuanHarga | null> {
    try {
      const query = new URLSearchParams({ nama, kategori });
      const res = await request<{ data: AcuanHarga }>(`/api/price-reference?${query}`);
      return res.data;
    } catch {
      return null;
    }
  },
};
