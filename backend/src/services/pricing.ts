import { HargaAcuanModel } from "../models/hargaAcuanModel";
import type { KategoriProduk } from "../types";

// ---------------------------------------------------------------------------------------------
// Harga acuan pasar: rentang harga wajar per jenis produk (tabel `harga_acuan`) dengan cadangan
// per kategori. Dipakai untuk menolak harga yang jauh di luar kewajaran saat produk dibuat/diubah.
// ---------------------------------------------------------------------------------------------

/** Dipakai bila nama produk tidak cocok dengan satu pun baris di tabel harga_acuan. */
export const HARGA_KATEGORI: Record<KategoriProduk, { min: number; maks: number }> = {
  "Makanan utama": { min: 8_000, maks: 50_000 },
  "Lauk & pendamping": { min: 1_000, maks: 30_000 },
  Minuman: { min: 2_000, maks: 25_000 },
  "Jajanan pasar": { min: 1_000, maks: 15_000 },
};

export interface Acuan {
  min: number;
  maks: number;
  /** Nama acuan yang dipakai, mis. "es jeruk" atau "Minuman" */
  untuk: string;
  dasar: "produk" | "kategori";
}

const normal = (teks: string) => ` ${teks.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

/** Mencari rentang harga untuk nama produk; kata kunci terpanjang yang cocok menang ("es teh" mengalahkan "es"). */
export async function cariAcuan(nama: string, kategori: KategoriProduk): Promise<Acuan> {
  const rows = await HargaAcuanModel.semua();
  const teks = normal(nama);
  const cocok = rows.filter((r) => teks.includes(normal(r.kata_kunci))).sort((a, b) => b.kata_kunci.length - a.kata_kunci.length)[0];
  if (cocok) return { min: cocok.harga_min, maks: cocok.harga_maks, untuk: cocok.kata_kunci, dasar: "produk" };
  return { ...HARGA_KATEGORI[kategori], untuk: kategori, dasar: "kategori" };
}

const rp = (n: number) => "Rp " + n.toLocaleString("id-ID");

/** Pesan galat bila harga di luar rentang; null bila wajar. */
export function periksaHarga(harga: number, acuan: Acuan): string | null {
  if (harga >= acuan.min && harga <= acuan.maks) return null;
  const arah = harga > acuan.maks ? "terlalu mahal" : "terlalu murah";
  return `Harga ${arah}. Harga wajar ${acuan.dasar === "produk" ? acuan.untuk : `kategori ${acuan.untuk}`} di pasar sekitar ${rp(acuan.min)} – ${rp(acuan.maks)}.`;
}
