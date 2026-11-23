import type { HargaAcuanItem, StatusAkun, TokoSuper } from "@/types";
import { ApiError, request } from "./api";

export type HasilSuper<T> = { ok: true; data: T } | { ok: false; message: string };

async function panggil<T>(path: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<HasilSuper<T>> {
  try {
    const res = await request<{ ok: boolean; data: T }>(`/api/super/${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
    return { ok: true, data: res.data };
  } catch (e) {
    return { ok: false, message: e instanceof ApiError ? e.message : "Tidak dapat terhubung ke server." };
  }
}

export interface DataTokoInput {
  nama: string;
  pemilik: string;
  lokasi: string;
  telepon: string;
}

// Dipanggil dari browser (komponen/hook). Lewat route handler Next karena token ada di cookie httpOnly.
export const superClient = {
  ubahToko: (id: number, data: DataTokoInput) => panggil<TokoSuper>(`stores/${id}`, "PATCH", data),
  ubahStatusToko: (id: number, status: StatusAkun) => panggil<{ id: number; status: StatusAkun }>(`stores/${id}/status`, "PATCH", { status }),

  ubahStatusAkun: (id: number, status: StatusAkun) => panggil<{ id: number; status: StatusAkun }>(`users/${id}/status`, "PATCH", { status }),

  tambahHarga: (data: Omit<HargaAcuanItem, "id">) => panggil<HargaAcuanItem>("price-ranges", "POST", data),
  ubahHarga: (id: number, data: Omit<HargaAcuanItem, "id">) => panggil<HargaAcuanItem>(`price-ranges/${id}`, "PATCH", data),
  hapusHarga: (id: number) => panggil<{ id: number }>(`price-ranges/${id}`, "DELETE"),
};
