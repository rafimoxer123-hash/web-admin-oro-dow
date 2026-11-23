import { randomUUID } from "node:crypto";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { BATAS_FOTO, hapusUnggahan, jenisGambar, simpanGambar, type HasilGambar } from "./upload";

/**
 * Penyimpanan foto di cloud (object storage berprotokol S3: Supabase Storage, Cloudflare R2, AWS S3).
 *
 * Alurnya (presigned URL): klien meminta izin -> server memeriksa lalu menandatangani URL berumur 60 detik ->
 * klien meng-PUT berkas langsung ke storage (byte foto tidak melewati server) -> klien memberi tahu server
 * "key"-nya -> server memverifikasi objeknya (ukuran + isi) baru menyimpan key itu di database.
 *
 * Bila variabel STORAGE_* belum diisi, aplikasi memakai penyimpanan lokal (folder uploads) seperti sebelumnya.
 */
// Dibaca saat dipakai (bukan saat modul dimuat) agar .env sudah termuat
const cfg = () => {
  const e = process.env;
  return { endpoint: e.STORAGE_ENDPOINT, region: e.STORAGE_REGION, bucket: e.STORAGE_BUCKET, kunci: e.STORAGE_ACCESS_KEY_ID, rahasia: e.STORAGE_SECRET_ACCESS_KEY, publik: e.STORAGE_PUBLIC_URL };
};
const bucket = () => cfg().bucket!;

export const penyimpananCloudAktif = () => {
  const c = cfg();
  return Boolean(c.endpoint && c.bucket && c.kunci && c.rahasia && c.publik);
};

let klien: S3Client | null = null;
function s3(): S3Client {
  const c = cfg();
  return (klien ??= new S3Client({
    region: c.region || "us-east-1",
    endpoint: c.endpoint,
    forcePathStyle: true, // Supabase/R2 memakai gaya path: <endpoint>/<bucket>/<key>
    credentials: { accessKeyId: c.kunci!, secretAccessKey: c.rahasia! },
  }));
}

const TIPE_DIIZINKAN: Record<string, "jpg" | "png"> = { "image/jpeg": "jpg", "image/png": "png" };
const MASA_URL_DETIK = 60;

/** Key objek: foto/<tokoId>/<uuid>.<ext>. Nama berkas asli tidak dipakai; key dibentuk server. */
const polaKey = (tokoId: number) => new RegExp(`^foto/${tokoId}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png)$`);
const keyMilikToko = (key: unknown, tokoId: number): key is string => typeof key === "string" && polaKey(tokoId).test(key);

/** URL publik sebuah key (bucket dibuat publik-baca; penulisan tetap hanya lewat URL bertanda tangan). */
export const urlPublikKey = (key: string) => `${cfg().publik!.replace(/\/+$/, "")}/${key}`;

/** Nilai di database yang merupakan key cloud (bukan "/uploads/..." lama atau "/images/..." bawaan). */
export const adalahKeyCloud = (nilai: string | null | undefined): boolean => Boolean(nilai?.startsWith("foto/"));

export type IzinUnggah =
  | { ok: true; key: string; url: string; headers: Record<string, string>; berlakuDetik: number }
  | { ok: false; status: number; message: string };

/** Langkah 1-2: memeriksa niat unggah lalu membuat presigned URL (PUT) berumur singkat. */
export async function buatIzinUnggah(tokoId: number, tipe: unknown, ukuran: unknown): Promise<IzinUnggah> {
  const ext = typeof tipe === "string" ? TIPE_DIIZINKAN[tipe] : undefined;
  if (!ext) return { ok: false, status: 400, message: "Foto harus berformat JPG atau PNG." };
  if (typeof ukuran !== "number" || !Number.isInteger(ukuran) || ukuran <= 0) return { ok: false, status: 400, message: "Ukuran foto tidak valid." };
  if (ukuran > BATAS_FOTO) return { ok: false, status: 413, message: "Ukuran foto maksimal 2 MB." };

  const key = `foto/${tokoId}/${randomUUID()}.${ext}`;
  // Content-Type dan ukuran ikut ditandatangani: storage menolak (403) bila klien mengirim yang lain
  const url = await getSignedUrl(s3(), new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: tipe as string, ContentLength: ukuran }), { expiresIn: MASA_URL_DETIK });
  return { ok: true, key, url, headers: { "Content-Type": tipe as string }, berlakuDetik: MASA_URL_DETIK };
}

export async function hapusObjek(key: string): Promise<void> {
  await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

/** Langkah 4: memastikan objek benar-benar ada, ≤ 2 MB, dan isinya JPG/PNG (magic bytes). Objek tak layak dihapus. */
async function verifikasiObjek(key: string): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
  try {
    const kepala = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    if ((kepala.ContentLength ?? 0) <= 0) throw new Error("kosong");
    if ((kepala.ContentLength ?? 0) > BATAS_FOTO) {
      await hapusObjek(key).catch(() => undefined);
      return { ok: false, status: 413, message: "Ukuran foto maksimal 2 MB." };
    }
    const awal = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key, Range: "bytes=0-11" }));
    const bytes = Buffer.from(await awal.Body!.transformToByteArray());
    if (!jenisGambar(bytes)) {
      await hapusObjek(key).catch(() => undefined);
      return { ok: false, status: 400, message: "Isi berkas bukan foto JPG/PNG yang valid." };
    }
    return { ok: true };
  } catch {
    return { ok: false, status: 400, message: "Foto belum terunggah ke penyimpanan. Coba unggah ulang." };
  }
}

/**
 * Menerima foto dari badan permintaan: `key` (sudah diunggah ke cloud lewat presigned URL) atau,
 * untuk penyimpanan lokal, `base64`. Mengembalikan nilai yang akan disimpan di database.
 */
export async function terimaFoto(tokoId: number, awalan: string, sumber: { key?: unknown; base64?: unknown }): Promise<HasilGambar> {
  if (sumber.key !== undefined && sumber.key !== null && sumber.key !== "") {
    if (!penyimpananCloudAktif()) return { ok: false, status: 400, message: "Penyimpanan cloud belum dikonfigurasi." };
    if (!keyMilikToko(sumber.key, tokoId)) return { ok: false, status: 400, message: "Foto tidak valid." };
    const v = await verifikasiObjek(sumber.key);
    return v.ok ? { ok: true, alamat: sumber.key } : v;
  }
  return simpanGambar(awalan, sumber.base64);
}

/** Menghapus foto lama: objek di cloud (storage dulu, supaya tak ada berkas yatim) atau berkas lokal. */
export async function hapusFoto(alamat: string | null | undefined, tokoId: number, awalan: string): Promise<void> {
  if (adalahKeyCloud(alamat)) {
    if (!keyMilikToko(alamat, tokoId) || !penyimpananCloudAktif()) return; // (keyMilikToko juga mempersempit tipe ke string)
    await hapusObjek(alamat).catch((e) => console.error("Gagal menghapus objek foto:", e instanceof Error ? e.message : e));
    return;
  }
  hapusUnggahan(alamat, awalan);
}
