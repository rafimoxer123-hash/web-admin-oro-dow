import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { jwtSecret } from "../middleware/auth";
import { VerifikasiEmailModel } from "../models/verifikasiEmailModel";
import { kirimKodeVerifikasi } from "./email";

export const MENIT_BERLAKU = 10;
export const MAKS_PERCOBAAN = 5;
const JEDA_KIRIM_DETIK = 60;
const MAKS_KIRIM_PER_JAM = 5;

/** Galat yang aman ditampilkan ke pengguna (kode HTTP ikut dibawa). */
export class GalatVerifikasi extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** Hash kode terikat ke id pengguna; kode 6 digit tidak boleh disimpan polos. */
export const hashKode = (userId: number, kode: string) => createHmac("sha256", jwtSecret()).update(`${userId}:${kode}`).digest("hex");

/** Membuat kode baru, menyimpan hash-nya, lalu mengirimnya ke email. Menerapkan jeda dan batas kirim per jam. */
export async function buatDanKirimKode(userId: number, email: string, nama: string, tujuan: "verifikasi" | "reset" = "verifikasi"): Promise<"email" | "log"> {
  const lama = await VerifikasiEmailModel.ambil(userId);
  if (lama) {
    if (lama.detikSejakKirim < JEDA_KIRIM_DETIK) throw new GalatVerifikasi(`Tunggu ${JEDA_KIRIM_DETIK - lama.detikSejakKirim} detik sebelum meminta kode baru.`, 429);
    if (lama.kirimJam >= MAKS_KIRIM_PER_JAM) throw new GalatVerifikasi("Terlalu banyak permintaan kode. Coba lagi dalam satu jam.", 429);
  }
  const kode = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await VerifikasiEmailModel.simpan(userId, hashKode(userId, kode), MENIT_BERLAKU);
  return kirimKodeVerifikasi(email, nama, kode, MENIT_BERLAKU, tujuan);
}

/** Memeriksa kode yang dimasukkan. Melempar GalatVerifikasi bila salah, kedaluwarsa, atau percobaan habis. */
export async function periksaKode(userId: number, kode: string): Promise<void> {
  const tersimpan = await VerifikasiEmailModel.ambil(userId);
  if (!tersimpan || tersimpan.kedaluwarsa || tersimpan.percobaan >= MAKS_PERCOBAAN) {
    throw new GalatVerifikasi("Kode sudah kedaluwarsa atau percobaan habis. Minta kode baru.");
  }
  const cocok = timingSafeEqual(Buffer.from(hashKode(userId, kode)), Buffer.from(tersimpan.kodeHash));
  if (!cocok) {
    await VerifikasiEmailModel.tambahPercobaan(userId);
    const sisa = MAKS_PERCOBAAN - tersimpan.percobaan - 1;
    throw new GalatVerifikasi(sisa > 0 ? `Kode salah. Sisa percobaan: ${sisa}.` : "Kode salah dan percobaan habis. Minta kode baru.");
  }
}
