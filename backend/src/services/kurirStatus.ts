import { KURIR_KODE, LAYANAN_KURIR, type KurirKode, type LayananKurir, type ModeKurir, type TahapKurir, type TarifKurir } from "../types/kurir";

// Aturan murni status kurir Biteship (tanpa database/jaringan) agar mudah diuji: label, tahap, aktif, dan bisa dibatalkan.

const LABEL_STATUS: Record<string, string> = {
  confirmed: "Mencari kurir",
  scheduled: "Terjadwal",
  allocated: "Kurir ditemukan",
  picking_up: "Kurir menuju lapak",
  picked: "Pesanan sudah diambil kurir",
  dropping_off: "Kurir menuju pembeli",
  in_transit: "Dalam perjalanan",
  on_hold: "Tertahan",
  delivered: "Terkirim ke pembeli",
  cancelled: "Dibatalkan",
  courier_not_found: "Kurir tidak ditemukan",
  rejected: "Ditolak kurir",
  return_in_transit: "Dikembalikan ke lapak",
  returned: "Sudah dikembalikan",
  disposed: "Dimusnahkan",
};

/** Status akhir: pengiriman tidak lagi berjalan dan pesanan boleh memanggil kurir lagi (kecuali delivered). */
const STATUS_SELESAI = new Set(["delivered", "cancelled", "courier_not_found", "rejected", "returned", "disposed"]);
/** Pembatalan hanya selama kurir belum mengambil pesanan. */
const STATUS_BISA_BATAL = new Set(["confirmed", "scheduled", "allocated", "picking_up"]);

/** Label bahasa Indonesia; status yang belum dikenal ditampilkan apa adanya (tanpa garis bawah). */
export const labelStatusKurir = (status: string): string => LABEL_STATUS[status] ?? `Status kurir: ${status.replace(/_/g, " ")}`;

export function tahapKurir(status: string): TahapKurir {
  if (status === "confirmed" || status === "scheduled") return "mencari";
  if (status === "allocated" || status === "picking_up") return "menjemput";
  if (status === "picked" || status === "dropping_off" || status === "in_transit" || status === "on_hold") return "mengantar";
  if (status === "delivered") return "selesai";
  return "gagal";
}

/** True selama pengiriman masih berjalan (termasuk status yang belum dikenal, agar tidak memanggil kurir ganda). */
export const statusKurirAktif = (status: string): boolean => !STATUS_SELESAI.has(status);

export const statusKurirBisaDibatalkan = (status: string): boolean => STATUS_BISA_BATAL.has(status);

/** Status Biteship yang valid sebagai teks (huruf kecil dan garis bawah, maks. 30 karakter). */
export const statusKurirValid = (v: unknown): v is string => typeof v === "string" && /^[a-z_]{1,30}$/.test(v);

export const adalahKurir = (v: unknown): v is KurirKode => KURIR_KODE.includes(v as KurirKode);
export const adalahLayanan = (v: unknown): v is LayananKurir => LAYANAN_KURIR.includes(v as LayananKurir);

const NAMA_KURIR: Record<KurirKode, string> = { gojek: "GoSend", grab: "GrabExpress" };
const NAMA_LAYANAN: Record<LayananKurir, string> = { instant: "Instant", same_day: "Same Day", instant_car: "Instant Car" };

/** Mis. ("gojek", "instant") -> "GoSend Instant", ("grab", "instant_car") -> "GrabExpress Instant Car". */
export const namaLayananKurir = (kurir: KurirKode, layanan: LayananKurir): string => `${NAMA_KURIR[kurir]} ${NAMA_LAYANAN[layanan]}`;

/** Tarif urut termurah dulu; harga sama diurutkan menurut kurir lalu layanan agar hasilnya selalu tetap. */
export function urutkanTarif(pilihan: TarifKurir[]): TarifKurir[] {
  return [...pilihan].sort((a, b) => a.harga - b.harga || a.kurir.localeCompare(b.kurir) || a.layanan.localeCompare(b.layanan));
}

/** Alasan (ditampilkan ke pedagang) mengapa kurir belum bisa dipanggil. */
export const ALASAN_KURIR = {
  nonaktif: "Fitur kurir belum diaktifkan di server.",
  belumDiterima: "Terima pesanan dulu sebelum memanggil kurir.",
  sudahSelesai: "Pesanan ini sudah selesai.",
  sudahDibatalkan: "Pesanan ini sudah dibatalkan.",
  belumDibayar: "Pembeli belum menyelesaikan pembayaran.",
  ambilDiLapak: "Pesanan ini diambil di lapak.",
  masihAktif: "Masih ada kurir yang aktif untuk pesanan ini.",
  tanpaTitik: "Alamat pembeli belum punya titik peta.",
  tanpaTeleponPembeli: "Nomor telepon pembeli belum ada.",
  tanpaTeleponToko: "Lengkapi nomor telepon toko di profil toko.",
} as const;

export interface SyaratPanggil {
  /** Status pesanan: Baru, Diproses, Selesai, Dibatalkan */
  status: string;
  /** Pesanan non-COD yang pembayaran online-nya belum lunas */
  belumDibayar: boolean;
  /** Null/kosong = diambil sendiri di lapak */
  alamat: string | null;
  lat: number | null;
  lng: number | null;
  /** Sudah dinormalkan (teleponBiteship); null bila tidak ada/tidak valid */
  teleponPembeli: string | null;
  /** Telepon toko, atau telepon akun pedagang bila toko belum punya; null bila tidak ada */
  teleponJemput: string | null;
}

/** Null bila kurir boleh dipanggil sekarang; selain itu alasannya. `adaAktif` = masih ada pengiriman yang berjalan. */
export function alasanTidakBisaPanggil(s: SyaratPanggil, adaAktif: boolean, mode: ModeKurir): string | null {
  if (mode === "nonaktif") return ALASAN_KURIR.nonaktif;
  if (s.status === "Selesai") return ALASAN_KURIR.sudahSelesai;
  if (s.status === "Dibatalkan") return ALASAN_KURIR.sudahDibatalkan;
  if (s.belumDibayar) return ALASAN_KURIR.belumDibayar;
  if (s.status !== "Diproses") return ALASAN_KURIR.belumDiterima;
  if (!s.alamat?.trim()) return ALASAN_KURIR.ambilDiLapak;
  if (adaAktif) return ALASAN_KURIR.masihAktif;
  if (s.lat === null || s.lng === null) return ALASAN_KURIR.tanpaTitik;
  if (!s.teleponPembeli) return ALASAN_KURIR.tanpaTeleponPembeli;
  if (!s.teleponJemput) return ALASAN_KURIR.tanpaTeleponToko;
  return null;
}

const SATUAN: Record<string, string> = { minute: "menit", minutes: "menit", mins: "menit", min: "menit", hour: "jam", hours: "jam", day: "hari", days: "hari" };

/**
 * Teks estimasi singkat dari tarif Biteship: shipment_duration_range + shipment_duration_unit ("1 - 3", "hours" -> "1–3 jam"),
 * atau teks `duration` ("1 - 3 Hours") bila keduanya tidak ada. Tanpa data: "-".
 */
export function estimasiBiteship(rentang: unknown, satuan: unknown, durasi: unknown): string {
  const rapikan = (teks: string) => teks.trim().replace(/\s*-\s*/g, "–").replace(/\s+/g, " ");
  if (typeof rentang === "string" && rentang.trim() && typeof satuan === "string") {
    const unit = SATUAN[satuan.trim().toLowerCase()];
    if (unit) return `${rapikan(rentang)} ${unit}`;
  }
  if (typeof durasi === "string" && durasi.trim()) {
    return rapikan(durasi).replace(/\b(minutes?|mins?|hours?|days?)\b/gi, (k) => SATUAN[k.toLowerCase()] ?? k);
  }
  return "-";
}
