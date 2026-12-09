/**
 * Kurir on-demand (GoSend / GrabExpress lewat Biteship) untuk pesanan antar.
 * "simulasi": backend tanpa kunci Biteship di luar produksi (tidak ada kurir sungguhan);
 * "nonaktif": fitur belum diaktifkan di server.
 */
export type ModeKurir = "biteship" | "simulasi" | "nonaktif";

export type KodeKurir = "gojek" | "grab";

export type LayananKurir = "instant" | "same_day" | "instant_car";

/** Tahap ringkas untuk tampilan: confirmed/scheduled → mencari, allocated/picking_up → menjemput, dst. */
export type TahapKurir = "mencari" | "menjemput" | "mengantar" | "selesai" | "gagal";

/** Satu pilihan tarif dari GET /api/orders/:kode/kurir/tarif. */
export interface TarifKurir {
  kurir: KodeKurir;
  layanan: LayananKurir;
  /** Mis. "GoSend Instant", "GrabExpress Same Day" */
  namaLayanan: string;
  /** Ongkos kurir dalam rupiah */
  harga: number;
  /** Teks singkat, mis. "1–3 jam" atau "± 45 menit" */
  estimasi: string;
}

export interface DaftarTarifKurir {
  mode: ModeKurir;
  pilihan: TarifKurir[];
}

export interface DriverKurir {
  nama: string | null;
  telepon: string | null;
  plat: string | null;
  /** URL foto kurir dari Biteship */
  foto: string | null;
}

export interface RiwayatPengiriman {
  status: string;
  statusLabel: string;
  /** ISO 8601 */
  waktu: string;
}

/** Pengiriman kurir untuk satu pesanan (aktif atau yang terakhir selesai/gagal). */
export interface PengirimanDto {
  id: number;
  kurir: KodeKurir;
  layanan: LayananKurir;
  namaLayanan: string;
  /** Status mentah Biteship: confirmed, allocated, picking_up, picked, dropping_off, delivered, cancelled, … */
  status: string;
  /** Status dalam bahasa Indonesia, mis. "Kurir menuju lapak" */
  statusLabel: string;
  tahap: TahapKurir;
  /** false untuk delivered, cancelled, courier_not_found, rejected, returned, disposed */
  aktif: boolean;
  /** true hanya untuk confirmed, scheduled, allocated, picking_up */
  bisaDibatalkan: boolean;
  /** Ongkos kurir (rupiah), dipotong dari saldo Biteship pasar, bukan dari pembeli */
  harga: number;
  nomorResi: string | null;
  linkLacak: string | null;
  /** null sampai kurir ditemukan */
  driver: DriverKurir | null;
  /** Urut dari yang paling lama */
  riwayat: RiwayatPengiriman[];
  simulasi: boolean;
  /** ISO 8601 */
  dibuatPada: string;
  /** ISO 8601 */
  diperbaruiPada: string;
}

/** Lapak tempat kurir menjemput (di dalam Pasar Oro-Oro Dowo), untuk ringkasan sebelum memesan. */
export interface LapakPenjemputan {
  nama: string;
  /** Mis. "Blok A-12" */
  lokasi: string;
}

/** GET /api/orders/:kode/kurir */
export interface InfoKurir {
  mode: ModeKurir;
  /** true bila kurir boleh dipanggil sekarang */
  bisaPanggil: boolean;
  /** Alasan (bahasa Indonesia) bila bisaPanggil false */
  alasan: string | null;
  /** Pesanan COD yang belum lunas: kurir TIDAK menagih uang dari pembeli */
  peringatanCod: boolean;
  /** Pengiriman terakhir pesanan ini; null bila belum pernah memanggil kurir */
  pengiriman: PengirimanDto | null;
}
