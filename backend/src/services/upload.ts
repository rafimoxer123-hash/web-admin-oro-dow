import fs from "node:fs";
import path from "node:path";

/** Folder penyimpanan foto (toko dan produk); disajikan sebagai /uploads (lihat index.ts). */
export const FOLDER_UNGGAHAN = path.join(__dirname, "../../uploads");
export const BATAS_FOTO = 2 * 1024 * 1024; // 2 MB, sama dengan yang tertulis di antarmuka

/** Jenis gambar ditentukan dari isi berkas (bukan dari nama atau tipe yang dikirim klien). */
export function jenisGambar(isi: Buffer): "png" | "jpg" | null {
  if (isi.length > 8 && isi.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (isi.length > 3 && isi[0] === 0xff && isi[1] === 0xd8 && isi[2] === 0xff) return "jpg";
  return null;
}

export type HasilGambar = { ok: true; alamat: string } | { ok: false; status: number; message: string };

/**
 * Memeriksa foto base64 (JPG/PNG, maks. 2 MB) lalu menyimpannya sebagai /uploads/<awalan>-<waktu>.<ext>.
 * @param awalan mis. "toko-3" atau "produk-3"
 */
export function simpanGambar(awalan: string, base64: unknown): HasilGambar {
  if (typeof base64 !== "string" || !/^[A-Za-z0-9+/=]+$/.test(base64)) return { ok: false, status: 400, message: "Berkas foto tidak valid." };

  const isi = Buffer.from(base64, "base64");
  if (isi.length === 0) return { ok: false, status: 400, message: "Berkas foto kosong." };
  if (isi.length > BATAS_FOTO) return { ok: false, status: 413, message: "Ukuran foto maksimal 2 MB." };
  const jenis = jenisGambar(isi);
  if (!jenis) return { ok: false, status: 400, message: "Foto harus berformat JPG atau PNG." };

  fs.mkdirSync(FOLDER_UNGGAHAN, { recursive: true });
  const nama = `${awalan}-${Date.now()}.${jenis}`;
  fs.writeFileSync(path.join(FOLDER_UNGGAHAN, nama), isi);
  return { ok: true, alamat: `/uploads/${nama}` };
}

/** Menghapus berkas unggahan lama; hanya yang berawalan tertentu agar tidak menyentuh berkas lain. */
export function hapusUnggahan(alamat: string | null | undefined, awalan: string) {
  if (alamat?.startsWith(`/uploads/${awalan}-`)) fs.rmSync(path.join(FOLDER_UNGGAHAN, path.basename(alamat)), { force: true });
}
