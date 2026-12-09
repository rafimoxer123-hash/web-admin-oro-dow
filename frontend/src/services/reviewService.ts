import type { DaftarUlasan } from "@/types";
import { authRequest } from "./serverApi";

// Dipanggil dari Server Component. Ulasan diberikan pembeli lewat aplikasi mobile.
export const reviewService = {
  /** Ulasan untuk toko milik pedagang yang login. */
  async getMine(): Promise<DaftarUlasan> {
    return (await authRequest<{ data: DaftarUlasan }>("/store/reviews")).data;
  },

  /** Ulasan seluruh toko (khusus super admin); isi tokoId untuk satu toko saja. */
  async getAll(tokoId?: number): Promise<DaftarUlasan> {
    return (await authRequest<{ data: DaftarUlasan }>(`/super/reviews${tokoId ? `?toko=${tokoId}` : ""}`)).data;
  },
};
