import type { AuthResult, PesananDto, StatusPesanan } from "@/types";
import { ApiError, request } from "./api";

export interface HalamanPesanan {
  data: PesananDto[];
  meta: { page: number; limit: number; total: number; totalPages: number };
  counts: Record<"Baru" | "Diproses" | "Selesai" | "Dibatalkan", number>;
  tanggalTersedia: string[];
}

// Dipanggil dari browser (hook). Lewat route handler Next karena token ada di cookie httpOnly.
export const orderClient = {
  async getPage(options: { page: number; limit: number; status: string; query: string; bayar: string; tanggal: string }): Promise<{ ok: true; halaman: HalamanPesanan } | { ok: false; message: string }> {
    try {
      const params = new URLSearchParams({ page: String(options.page), limit: String(options.limit) });
      if (options.status !== "Semua") params.set("status", options.status);
      if (options.query) params.set("q", options.query);
      if (options.bayar !== "Semua pembayaran") params.set("bayar", options.bayar);
      if (options.tanggal) params.set("tanggal", options.tanggal);
      const halaman = await request<HalamanPesanan>(`/api/orders?${params}`);
      return { ok: true, halaman };
    } catch (e) {
      return { ok: false, message: e instanceof ApiError ? e.message : "Tidak dapat terhubung ke server." };
    }
  },

  /** @param id id pesanan seperti di tampilan, mis. "#ORD-1032" */
  async updateStatus(id: string, status: StatusPesanan): Promise<AuthResult> {
    try {
      return await request<AuthResult>(`/api/orders/${encodeURIComponent(id.replace("#", ""))}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    } catch (e) {
      return { ok: false, message: e instanceof ApiError ? e.message : "Tidak dapat terhubung ke server." };
    }
  },
};
