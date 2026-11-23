import type { PendapatanKategori } from "./payment";

export type PeriodePenjualan = "Harian" | "Mingguan" | "Bulanan";

export interface DataPenjualan {
  label: string;
  total: number;
  /** Teks pembanding, mis. "8,2% dari minggu lalu"; arah null bila tak ada pembanding. */
  delta: string;
  arah: "naik" | "turun" | null;
  sumbuY: string[];
  max: number;
  x: string[];
  nilai: number[];
}

export interface DataTren {
  x: string[];
  sumbuY: string[];
  max: number;
  pendapatan: number[];
  pengeluaran: number[];
}

export interface RincianPengeluaran {
  nama: string;
  jumlah: number;
  persen: number;
  warna: string;
}

export interface Transaksi {
  id: string;
  waktu: string;
  ket: string;
  kategori: string;
  metode: string;
  jumlah: number;
}

export type JenisTransaksi = "Semua jenis" | "Pendapatan" | "Pengeluaran";

export interface RingkasanDashboard {
  totalPesanan: number;
  deltaPesanan: number | null;
  totalPendapatan: number;
  deltaPendapatan: number | null;
  pesananSelesai: number;
  persenSelesai: number;
  produkAktif: number;
}

/** Perubahan dibanding bulan lalu; null bila bulan lalu belum punya data. */
export interface RingkasanKeuangan {
  periode: string;
  pendapatan: number;
  deltaPendapatan: number | null;
  pengeluaran: number;
  persenPengeluaran: number;
  laba: number;
  deltaLaba: number | null;
  margin: number;
  deltaMargin: number | null;
}

/** Laporan keuangan satu bulan, dibentuk dari data backend (lihat lib/mappers/report.ts). */
export interface LaporanKeuangan {
  /** mis. "Oktober 2026" */
  namaBulan: string;
  namaBulanLalu: string;
  ringkasan: RingkasanKeuangan;
  tren: DataTren;
  rincianPengeluaran: RincianPengeluaran[];
  perKategori: PendapatanKategori[];
  transaksi: Transaksi[];
  totalTransaksi: number;
  pesananSelesai: number;
}
