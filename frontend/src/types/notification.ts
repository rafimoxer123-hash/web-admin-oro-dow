import type { StatusPesanan } from "./order";

export type JenisNotif = "Pesanan Masuk" | "Sistem";
export type TabNotifikasi = "Semua" | JenisNotif;

interface NotifDasar {
  id: number;
  waktu: string;
  dibaca: boolean;
}

export interface NotifPesanan extends NotifDasar {
  jenis: "Pesanan Masuk";
  judul: string;
  badge?: string;
  /** Item pertama pesanan, mis. "Rawon daging" atau "Rawon daging +2 lainnya" */
  menu: string;
  pemesan: string;
  /** Kode pesanan seperti di tampilan, mis. "#ORD-1032" */
  kode: string;
  porsi: number;
  total: number;
  status: StatusPesanan;
  /** Alamat antar bila pesanan dari aplikasi mobile; null untuk ambil di warung */
  alamat: string | null;
}

export interface NotifSistem extends NotifDasar {
  jenis: "Sistem";
  judul: string;
  isi: string;
  sumber: string;
}

export type Notifikasi = NotifPesanan | NotifSistem;
