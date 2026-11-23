import type { PesananDto } from "./order";

export type StatusAkun = "menunggu" | "aktif" | "ditangguhkan";
export type PeranAkun = "pedagang" | "admin" | "superadmin" | "pembeli";

/** Toko beserta akun pemilik dan angka ringkas (bentuk dari GET /api/super/stores). */
export interface TokoSuper {
  id: number;
  nama: string;
  pemilik: string;
  lokasi: string;
  telepon: string | null;
  foto: string | null;
  email: string | null;
  status: StatusAkun;
  /** ISO 8601 */
  terdaftarPada: string;
  jumlahProduk: number;
  jumlahPesanan: number;
  pendapatan: number;
  pesananTerakhir: string | null;
}

export interface DetailTokoSuper {
  toko: TokoSuper;
  produk: { id: number; nama: string; kategori: string; harga: number; stok: number; aktif: boolean }[];
  pesananTerbaru: PesananDto[];
}

export interface RingkasanPasar {
  toko: { total: number; aktif: number; menunggu: number; ditangguhkan: number };
  pengguna: { pedagang: number; admin: number; superadmin: number; pembeli: number };
  pesanan: { total: number; selesai: number; pendapatan: number };
  produk: { total: number; aktif: number };
  ai: { insight7Hari: number; asisten7Hari: number };
  audit24Jam: number;
  tokoTeratas: { id: number; nama: string; pesananSelesai: number; pendapatan: number }[];
}

export interface Pengguna {
  id: number;
  nama: string;
  email: string | null;
  role: PeranAkun;
  status: StatusAkun;
  tokoId: number | null;
  toko: string | null;
  telepon: string | null;
  /** ISO 8601; null bila tidak diketahui */
  terdaftarPada: string | null;
}

export interface BarisAudit {
  id: number;
  pelaku: string | null;
  peran: string | null;
  aksi: string;
  objek: string;
  objekId: number | null;
  detail: string | null;
  /** ISO 8601 */
  waktu: string;
}

/** Satu baris harga acuan pasar yang dikelola super admin. */
export interface HargaAcuanItem {
  id: number;
  kataKunci: string;
  min: number;
  maks: number;
}
