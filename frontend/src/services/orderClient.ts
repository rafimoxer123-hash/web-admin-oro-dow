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
  /** @returns bila gagal dan server menjawab, `status` berisi kode HTTP-nya (mis. 401: sesi berakhir). */
  async getPage(options: { page: number; limit: number; status: string; query: string; bayar: string; tanggal: string }): Promise<{ ok: true; halaman: HalamanPesanan } | { ok: false; message: string; status?: number }> {
    try {
      const params = new URLSearchParams({ page: String(options.page), limit: String(options.limit) });
      if (options.status !== "Semua") params.set("status", options.status);
      if (options.query) params.set("q", options.query);
      if (options.bayar !== "Semua pembayaran") params.set("bayar", options.bayar);
      if (options.tanggal) params.set("tanggal", options.tanggal);
      // Selalu data terbaru: dipakai juga untuk pemantauan berkala status bayar
      const halaman = await request<HalamanPesanan>(`/api/orders?${params}`, { cache: "no-store" });
      return { ok: true, halaman };
    } catch (e) {
      if (e instanceof ApiError) return { ok: false, message: e.message, status: e.status };
      return { ok: false, message: "Tidak dapat terhubung ke server." };
    }
  },

  /**
   * Pesanan terbaru (urutan dan isi sama dengan orderService.getRecent di server), tanpa hitungan per status:
   * satu permintaan ringan untuk pemeriksaan berkala.
   * @returns bila gagal dan server menjawab, `status` berisi kode HTTP-nya (mis. 429: dibatasi pembatas backend).
   */
  async getTerbaru(limit: number): Promise<{ ok: true; data: PesananDto[] } | { ok: false; message: string; status?: number }> {
    try {
      const res = await request<{ data: PesananDto[] }>(`/api/orders?limit=${limit}`, { cache: "no-store" });
      return { ok: true, data: res.data };
    } catch (e) {
      if (e instanceof ApiError) return { ok: false, message: e.message, status: e.status };
      return { ok: false, message: "Tidak dapat terhubung ke server." };
    }
  },

  /**
   * @param id id pesanan seperti di tampilan, mis. "#ORD-1032"
   * @returns bila gagal dan server menjawab, `status` berisi kode HTTP-nya (mis. 409: keadaan pesanan sudah berubah,
   * misalnya baru saja dibayar); kosong bila server tidak dapat dihubungi.
   */
  async updateStatus(id: string, status: StatusPesanan): Promise<AuthResult & { status?: number }> {
    try {
      return await request<AuthResult>(`/api/orders/${encodeURIComponent(id.replace("#", ""))}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    } catch (e) {
      if (e instanceof ApiError) return { ok: false, message: e.message, status: e.status };
      return { ok: false, message: "Tidak dapat terhubung ke server." };
    }
  },
};
