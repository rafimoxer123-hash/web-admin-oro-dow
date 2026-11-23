import type { RowDataPacket } from "mysql2";

export type StatusPesanan = "Baru" | "Diproses" | "Selesai" | "Dibatalkan";
export const STATUS_PESANAN: readonly StatusPesanan[] = ["Baru", "Diproses", "Selesai", "Dibatalkan"];

/** Alur status yang diizinkan: Baru → Diproses → Selesai. Pesanan yang masih Baru juga boleh ditolak (Dibatalkan). */
export const STATUS_BERIKUTNYA: Record<StatusPesanan, StatusPesanan | null> = {
  Baru: "Diproses",
  Diproses: "Selesai",
  Dibatalkan: null,
  Selesai: null,
};

export type KategoriProduk = "Makanan utama" | "Lauk & pendamping" | "Minuman" | "Jajanan pasar";
export const KATEGORI_PRODUK: readonly KategoriProduk[] = ["Makanan utama", "Lauk & pendamping", "Minuman", "Jajanan pasar"];

/** Stok di bawah atau sama dengan angka ini (tapi > 0) dihitung menipis. */
export const STOK_MENIPIS = 10;

export interface ProdukRow extends RowDataPacket {
  id: number;
  nama: string;
  kategori: KategoriProduk;
  harga: number;
  stok: number;
  aktif: number;
  foto: string | null;
}

export interface ProdukDto {
  id: number;
  nama: string;
  kategori: KategoriProduk;
  harga: number;
  stok: number;
  aktif: boolean;
  /** Alamat foto unggahan; null bila pedagang tidak mengunggah foto */
  foto: string | null;
}

export interface AuthUser {
  id: number;
  role: string;
  tokoId: number | null;
}

export interface UserRow extends RowDataPacket {
  id: number;
  nama: string;
  email: string;
  password_hash: string;
  role: string;
  status: "menunggu" | "aktif" | "ditangguhkan";
  toko_id: number | null;
  auth_version: number;
  google_sub?: string | null;
}

export interface PesananRow extends RowDataPacket {
  id: number;
  kode: string;
  pembeli: string;
  metode: string;
  lunas: number;
  status: StatusPesanan;
  total: number;
  alamat: string | null;
  alamat_lat: string | null;
  alamat_lng: string | null;
  catatan: string | null;
  dibuat_pada: Date;
}

export interface PesananItemRow extends RowDataPacket {
  pesanan_id: number;
  nama: string;
  qty: number;
  harga: number;
}

export interface PesananDto {
  kode: string;
  pembeli: string;
  metode: string;
  lunas: boolean;
  status: StatusPesanan;
  total: number;
  alamat: string | null;
  alamatLat: number | null;
  alamatLng: number | null;
  catatan: string | null;
  dibuatPada: string;
  items: { nama: string; qty: number; harga: number }[];
}

export const KATEGORI_PENGELUARAN = ["Bahan baku", "Operasional", "Sewa lapak"] as const;
export type KategoriBayar = "E-Wallet / Instant" | "Transfer Bank (Virtual Account)" | "Tunai (COD)";

/** Mengelompokkan metode bayar pesanan ke kategori seperti di aplikasi pelanggan. */
export function kategoriBayar(metode: string): KategoriBayar {
  if (metode.toUpperCase().endsWith("VA")) return "Transfer Bank (Virtual Account)";
  if (metode.toUpperCase() === "COD") return "Tunai (COD)";
  return "E-Wallet / Instant";
}

export interface TransaksiDto {
  id: string;
  /** ISO 8601 */
  waktu: string;
  ket: string;
  kategori: string;
  metode: string;
  /** Positif = pendapatan, negatif = pengeluaran. */
  jumlah: number;
}

export interface LaporanKeuanganDto {
  tahun: number;
  bulan: number;
  jumlahHari: number;
  pendapatan: number;
  pengeluaran: number;
  pendapatanBulanLalu: number;
  pengeluaranBulanLalu: number;
  pesananSelesai: number;
  /** Enam kelompok: tgl 1–5, 6–10, 11–15, 16–20, 21–25, 26–akhir bulan. */
  trenPendapatan: number[];
  trenPengeluaran: number[];
  rincianPengeluaran: { nama: string; jumlah: number }[];
  perKategoriBayar: { kategori: string; jumlah: number }[];
  totalTransaksi: number;
  transaksi: TransaksiDto[];
}

export interface DashboardDto {
  /** Hari acuan "hari ini" (YYYY-MM-DD): hari terakhir yang punya pesanan, atau hari ini bila belum ada. */
  hari: string;
  ringkasan: { totalPesanan: number; totalPesananKemarin: number; pesananSelesai: number; pendapatan: number; pendapatanKemarin: number; produkAktif: number };
  /** Pendapatan per 2 jam, pukul 06–21 (8 titik). */
  harian: { nilai: number[]; total: number; totalKemarin: number };
  /** 7 hari terakhir berakhir di hari acuan. */
  mingguan: { tanggal: string[]; nilai: number[]; total: number; totalSebelumnya: number };
  /** Bulan hari acuan, per 5 hari. */
  bulanan: { tahun: number; bulan: number; jumlahHari: number; nilai: number[]; total: number; totalBulanLalu: number };
  favorit: { nama: string; porsi: number; total: number; foto: string | null }[];
}
