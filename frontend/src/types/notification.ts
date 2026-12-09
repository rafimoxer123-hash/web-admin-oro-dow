import type { Pesanan, StatusPesanan } from "./order";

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
  /** Data bayar pesanan (lihat Pesanan): untuk lencana status bayar, penjaga tombol Terima/Tolak, dan catatan refund */
  metode: Pesanan["metode"];
  lunas: Pesanan["lunas"];
  bisaDiproses: Pesanan["bisaDiproses"];
  /** Termasuk perluRefund dan alasanRefund (opsional; baca lewat alasanRefund() di lib/pembayaran) */
  pembayaran: Pesanan["pembayaran"];
}

export interface NotifSistem extends NotifDasar {
  jenis: "Sistem";
  judul: string;
  isi: string;
  sumber: string;
}

export type Notifikasi = NotifPesanan | NotifSistem;
