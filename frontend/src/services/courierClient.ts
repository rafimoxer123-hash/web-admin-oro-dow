import type { DaftarTarifKurir, InfoKurir, KodeKurir, LayananKurir, PengirimanDto } from "@/types";
import { ApiError, request } from "./api";

/** `status`: kode HTTP dari backend bila ada (mis. 409 = masih ada kurir aktif). */
export type HasilKurir<T> = { ok: true; data: T } | { ok: false; message: string; status?: number };

/** @param kode kode pesanan, boleh dengan "#", mis. "#ORD-1032" */
const alamat = (kode: string, sub = "") => `/api/orders/${encodeURIComponent(kode.replace("#", ""))}/kurir${sub}`;

async function kirim<T>(url: string, init: RequestInit = {}): Promise<HasilKurir<T>> {
  try {
    const res = await request<{ ok: boolean; data: T }>(url, init);
    return { ok: true, data: res.data };
  } catch (e) {
    return e instanceof ApiError ? { ok: false, message: e.message, status: e.status } : { ok: false, message: "Tidak dapat terhubung ke server." };
  }
}

// Dipanggil dari browser (hook). Lewat route handler Next karena token ada di cookie httpOnly.
export const courierClient = {
  getInfo: (kode: string) => kirim<InfoKurir>(alamat(kode), { cache: "no-store" }),

  getTarif: (kode: string) => kirim<DaftarTarifKurir>(alamat(kode, "/tarif"), { cache: "no-store" }),

  panggil: (kode: string, pilihan: { kurir: KodeKurir; layanan: LayananKurir }) =>
    kirim<PengirimanDto>(alamat(kode), { method: "POST", body: JSON.stringify({ kurir: pilihan.kurir, layanan: pilihan.layanan }) }),

  /** @param alasan opsional, maks. 200 karakter */
  batal: (kode: string, alasan?: string) => kirim<PengirimanDto>(alamat(kode, "/batal"), { method: "POST", body: JSON.stringify(alasan ? { alasan } : {}) }),
};
