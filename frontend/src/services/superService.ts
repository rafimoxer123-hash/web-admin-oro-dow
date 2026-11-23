import type { BarisAudit, DetailTokoSuper, HargaAcuanItem, Pengguna, RingkasanPasar, TokoSuper } from "@/types";
import { authRequest } from "./serverApi";

// Dipanggil dari Server Component (khusus super admin). Untuk aksi dari browser lihat superClient.ts.
export const superService = {
  async getOverview(): Promise<RingkasanPasar> {
    return (await authRequest<{ data: RingkasanPasar }>("/super/overview")).data;
  },

  async getStores(): Promise<TokoSuper[]> {
    return (await authRequest<{ data: TokoSuper[] }>("/super/stores")).data;
  },

  async getStore(id: string): Promise<DetailTokoSuper | null> {
    try {
      return (await authRequest<{ data: DetailTokoSuper }>(`/super/stores/${encodeURIComponent(id)}`)).data;
    } catch {
      return null; // id tidak valid / toko tidak ada
    }
  },

  async getUsers(): Promise<Pengguna[]> {
    return (await authRequest<{ data: Pengguna[] }>("/super/users")).data;
  },

  async getAudit(limit = 100): Promise<BarisAudit[]> {
    return (await authRequest<{ data: BarisAudit[] }>(`/super/audit?limit=${limit}`)).data;
  },

  async getPriceRanges(): Promise<HargaAcuanItem[]> {
    return (await authRequest<{ data: HargaAcuanItem[] }>("/super/price-ranges")).data;
  },
};
