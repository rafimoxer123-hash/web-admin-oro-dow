import { toDashboard, type Dashboard, type DashboardApi } from "@/lib/mappers/dashboard";
import { toLaporanKeuangan, type LaporanKeuanganApi } from "@/lib/mappers/report";
import type { LaporanKeuangan } from "@/types";
import { authRequest } from "./serverApi";

export const reportService = {
  /** Bahan halaman Ringkasan: kartu hari ini, grafik penjualan, dan produk terlaris. */
  async getDashboard(): Promise<Dashboard> {
    const res = await authRequest<{ data: DashboardApi }>("/reports/dashboard");
    return toDashboard(res.data);
  },

  /** Laporan keuangan bulan terakhir yang punya catatan (atau ?bulan=YYYY-MM). */
  async getFinanceReport(bulan?: string): Promise<LaporanKeuangan> {
    const res = await authRequest<{ data: LaporanKeuanganApi }>(`/reports/finance${bulan ? `?bulan=${encodeURIComponent(bulan)}` : ""}`);
    return toLaporanKeuangan(res.data);
  },
};
