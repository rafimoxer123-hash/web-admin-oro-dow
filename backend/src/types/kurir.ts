// Tipe fitur kurir on-demand (GoSend/GrabExpress lewat Biteship). Bentuk DTO di sini adalah kontrak API
// dengan web admin (lihat /api/orders/:kode/kurir*) dan aplikasi pembeli (GET /api/buyer/orders/:kode).

/** "biteship" bila BITESHIP_API_KEY diatur, "simulasi" tanpa kunci di luar production, selain itu "nonaktif". */
export type ModeKurir = "biteship" | "simulasi" | "nonaktif";

export const KURIR_KODE = ["gojek", "grab"] as const;
export type KurirKode = (typeof KURIR_KODE)[number];

export const LAYANAN_KURIR = ["instant", "same_day", "instant_car"] as const;
export type LayananKurir = (typeof LAYANAN_KURIR)[number];

/** Penyedia yang mencatat satu pemesanan kurir (kolom pengiriman.penyedia). */
export type PenyediaKurir = "biteship" | "simulasi";

export interface Titik {
  lat: number;
  lng: number;
}

/** Tahap ringkas untuk tampilan: dihitung dari status Biteship. */
export type TahapKurir = "mencari" | "menjemput" | "mengantar" | "selesai" | "gagal";

export interface TarifKurir {
  kurir: KurirKode;
  layanan: LayananKurir;
  /** Mis. "GoSend Instant", "GrabExpress Same Day" */
  namaLayanan: string;
  /** Ongkos kurir (Rp) yang ditagihkan ke saldo Biteship pasar */
  harga: number;
  /** Teks singkat, mis. "1–3 jam" atau "± 45 menit" */
  estimasi: string;
}

export interface DriverKurir {
  nama: string | null;
  telepon: string | null;
  plat: string | null;
  foto: string | null;
}

/** Satu perubahan status seperti disimpan di kolom JSON pengiriman.riwayat. */
export interface RiwayatKurir {
  status: string;
  /** ISO 8601 */
  waktu: string;
}

export interface RiwayatKurirDto extends RiwayatKurir {
  statusLabel: string;
}

export interface PengirimanDto {
  id: number;
  kurir: KurirKode;
  layanan: LayananKurir;
  namaLayanan: string;
  /** Status mentah Biteship: confirmed, allocated, picking_up, picked, dropping_off, delivered, cancelled, dst. */
  status: string;
  statusLabel: string;
  tahap: TahapKurir;
  aktif: boolean;
  bisaDibatalkan: boolean;
  harga: number;
  nomorResi: string | null;
  linkLacak: string | null;
  /** Null sampai kurir ditemukan */
  driver: DriverKurir | null;
  /** Urut dari yang paling lama */
  riwayat: RiwayatKurirDto[];
  simulasi: boolean;
  dibuatPada: string;
  diperbaruiPada: string;
}

export interface InfoKurir {
  mode: ModeKurir;
  /** True bila kurir boleh dipanggil sekarang */
  bisaPanggil: boolean;
  /** Alasan (bahasa Indonesia) bila bisaPanggil false */
  alasan: string | null;
  /** Metode COD dan belum lunas: kurir TIDAK menagih uang ke pembeli */
  peringatanCod: boolean;
  /** Pengiriman terbaru pesanan ini (aktif atau yang terakhir selesai/gagal); null bila belum pernah */
  pengiriman: PengirimanDto | null;
}
