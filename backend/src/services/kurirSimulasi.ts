import type { DriverKurir, KurirKode, LayananKurir, RiwayatKurir, TarifKurir, Titik } from "../types/kurir";
import { namaLayananKurir } from "./kurirStatus";

// Kurir simulasi untuk pengembangan (tanpa BITESHIP_API_KEY dan NODE_ENV bukan production): tarif dari jarak,
// pemesanan tanpa panggilan keluar, dan status yang maju sendiri seiring waktu. Semua fungsi di sini murni
// (tanpa database) agar bisa diuji; penyimpanan ke tabel pengiriman ada di services/kurir.ts.

/** Jarak garis lurus (km) antara dua titik, rumus haversine. */
export function jarakKm(a: Titik, b: Titik): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Jarak maksimal kurir simulasi (km dari pasar), meniru batas umum GoSend/GrabExpress. */
export const JARAK_MAKS_SIMULASI_KM = 40;

interface RumusTarif {
  kurir: KurirKode;
  layanan: LayananKurir;
  dasar: number;
  perKm: number;
}

/** Tarif rekaan (Rp): biaya dasar + per km. Same Day lebih murah, Instant Car lebih mahal. */
const RUMUS_TARIF: RumusTarif[] = [
  { kurir: "gojek", layanan: "instant", dasar: 10_000, perKm: 2_500 },
  { kurir: "grab", layanan: "instant", dasar: 9_500, perKm: 2_600 },
  { kurir: "gojek", layanan: "same_day", dasar: 8_000, perKm: 1_500 },
  { kurir: "grab", layanan: "same_day", dasar: 7_500, perKm: 1_600 },
  { kurir: "grab", layanan: "instant_car", dasar: 25_000, perKm: 4_500 },
];

/** Dibulatkan ke atas ke kelipatan Rp500. */
export const bulatkanKe500 = (n: number) => Math.ceil(n / 500) * 500;

function estimasiSimulasi(layanan: LayananKurir, km: number): string {
  if (layanan === "same_day") return "6–8 jam";
  // Kurir menuju lapak ± 15 menit (mobil ± 20 menit), lalu ± 4 menit per km di dalam kota; dibulatkan ke 5 menit
  const menit = (layanan === "instant_car" ? 20 : 15) + km * 4;
  return `± ${Math.ceil(menit / 5) * 5} menit`;
}

/** Pilihan tarif simulasi untuk jarak `km` dari pasar; kosong bila di luar jangkauan. */
export function tarifSimulasi(km: number): TarifKurir[] {
  if (!Number.isFinite(km) || km < 0 || km > JARAK_MAKS_SIMULASI_KM) return [];
  return RUMUS_TARIF.map((r) => ({
    kurir: r.kurir,
    layanan: r.layanan,
    namaLayanan: namaLayananKurir(r.kurir, r.layanan),
    // Pembulatan perkalian dulu agar kesalahan pecahan (mis. 2999,9999) tidak menggeser hasil ke kelipatan berikutnya
    harga: bulatkanKe500(r.dasar + Math.round(r.perKm * km)),
    estimasi: estimasiSimulasi(r.layanan, km),
  }));
}

/** Urutan status simulasi; maju satu langkah tiap KURIR_SIMULASI_DETIK detik sejak pemesanan. */
export const URUTAN_SIMULASI = ["confirmed", "allocated", "picking_up", "picked", "dropping_off", "delivered"] as const;

export const DRIVER_SIMULASI: DriverKurir = { nama: "Budi Santoso (simulasi)", telepon: "081200000000", plat: "N 1234 SIM", foto: null };

/** Status simulasi dan riwayat lengkapnya pada waktu `sekarang` (waktu tiap langkah = jadwalnya, bukan saat dibaca). */
export function statusSimulasi(dibuatPada: Date, sekarang: Date, detikPerLangkah: number): { status: string; riwayat: RiwayatKurir[] } {
  const langkahMs = Math.max(1, detikPerLangkah) * 1000;
  const lewat = Math.max(0, sekarang.getTime() - dibuatPada.getTime());
  const indeks = Math.min(URUTAN_SIMULASI.length - 1, Math.floor(lewat / langkahMs));
  const riwayat = URUTAN_SIMULASI.slice(0, indeks + 1).map((status, i) => ({ status, waktu: new Date(dibuatPada.getTime() + i * langkahMs).toISOString() }));
  return { status: URUTAN_SIMULASI[indeks], riwayat };
}

export interface MajuSimulasi {
  status: string;
  riwayat: RiwayatKurir[];
  /** Driver rekaan sejak "allocated"; null sebelum itu */
  driver: DriverKurir | null;
}

/**
 * Perubahan yang perlu disimpan bila pengiriman simulasi sudah waktunya maju; null bila tidak ada perubahan
 * (belum waktunya, sudah delivered, atau sudah keluar dari urutan, mis. cancelled). Riwayat lama dipertahankan.
 */
export function majukanSimulasi(p: { status: string; dibuatPada: Date; riwayat: RiwayatKurir[] }, sekarang: Date, detikPerLangkah: number): MajuSimulasi | null {
  const indeksSekarang = (URUTAN_SIMULASI as readonly string[]).indexOf(p.status);
  if (indeksSekarang < 0) return null;
  const target = statusSimulasi(p.dibuatPada, sekarang, detikPerLangkah);
  const indeksTarget = (URUTAN_SIMULASI as readonly string[]).indexOf(target.status);
  if (indeksTarget <= indeksSekarang) return null;
  return {
    status: target.status,
    riwayat: [...p.riwayat, ...target.riwayat.slice(indeksSekarang + 1)],
    driver: indeksTarget >= 1 ? DRIVER_SIMULASI : null,
  };
}
