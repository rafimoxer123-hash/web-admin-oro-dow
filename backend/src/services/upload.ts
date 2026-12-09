import fs from "node:fs";
import path from "node:path";
import cloudinary from "./cloudinary";

/** Folder penyimpanan foto lama (disajikan sebagai /uploads di index.ts untuk data lama/seed). */
export const FOLDER_UNGGAHAN = path.join(__dirname, "../../uploads");
export const BATAS_FOTO = 2 * 1024 * 1024; // 2 MB, sama dengan yang tertulis di antarmuka
const FOLDER_CLOUDINARY = "pasar-oro-oro-dowo";

/** Jenis gambar ditentukan dari isi berkas (bukan dari nama atau tipe yang dikirim klien). */
export function jenisGambar(isi: Buffer): "png" | "jpg" | null {
  if (isi.length > 8 && isi.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (isi.length > 3 && isi[0] === 0xff && isi[1] === 0xd8 && isi[2] === 0xff) return "jpg";
  return null;
}

export type HasilGambar = { ok: true; alamat: string } | { ok: false; status: number; message: string };

/** Helper untuk mengunggah Buffer ke Cloudinary dan mengembalikan URL HTTPS. */
function unggahBufferKeCloudinary(isi: Buffer, publicId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: FOLDER_CLOUDINARY,
        public_id: publicId,
        resource_type: "image",
      },
      (error, result) => {
        if (error || !result) return reject(error ?? new Error("Gagal mengunggah gambar ke Cloudinary."));
        resolve(result.secure_url);
      }
    );
    stream.end(isi);
  });
}

/**
 * Memeriksa foto base64 (JPG/PNG, maks. 2 MB) lalu mengunggahnya ke Cloudinary.
 * @param awalan mis. "toko-3" atau "produk-3"
 */
export async function simpanGambar(awalan: string, base64: unknown): Promise<HasilGambar> {
  if (typeof base64 !== "string" || !/^[A-Za-z0-9+/=]+$/.test(base64)) {
    return { ok: false, status: 400, message: "Berkas foto tidak valid." };
  }

  const isi = Buffer.from(base64, "base64");
  if (isi.length === 0) return { ok: false, status: 400, message: "Berkas foto kosong." };
  if (isi.length > BATAS_FOTO) return { ok: false, status: 413, message: "Ukuran foto maksimal 2 MB." };
  const jenis = jenisGambar(isi);
  if (!jenis) return { ok: false, status: 400, message: "Foto harus berformat JPG atau PNG." };

  try {
    const publicId = `${awalan}-${Date.now()}`;
    const alamat = await unggahBufferKeCloudinary(isi, publicId);
    return { ok: true, alamat };
  } catch (err) {
    console.error("Error upload Cloudinary:", err);
    return { ok: false, status: 500, message: "Gagal mengunggah foto ke cloud storage." };
  }
}

/** Menghapus berkas unggahan lama (baik di Cloudinary maupun folder lokal lama). */
export async function hapusUnggahan(alamat: string | null | undefined, awalan: string) {
  if (!alamat) return;

  // Hapus jika foto tersimpan di Cloudinary
  if (alamat.includes("res.cloudinary.com")) {
    try {
      const urlPath = new URL(alamat).pathname;
      const namaBerkas = urlPath.split("/").pop()?.replace(/\.[^/.]+$/, "");
      if (namaBerkas && namaBerkas.startsWith(`${awalan}-`)) {
        await cloudinary.uploader.destroy(`${FOLDER_CLOUDINARY}/${namaBerkas}`);
      }
    } catch (err) {
      console.error("Error hapus gambar Cloudinary:", err);
    }
    return;
  }

  // Fallback: hapus jika foto lama masih tersimpan di folder lokal /uploads
  if (alamat.startsWith(`/uploads/${awalan}-`)) {
    fs.rmSync(path.join(FOLDER_UNGGAHAN, path.basename(alamat)), { force: true });
  }
}