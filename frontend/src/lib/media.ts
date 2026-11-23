/** Alamat dasar backend (tanpa /api); foto yang diunggah disajikan dari sini sebagai /uploads/... */
export const BACKEND_ORIGIN = (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:5000/api").replace(/\/api\/?$/, "");

export const BATAS_FOTO_MB = 2;

/** Alamat foto dari backend (mis. "/uploads/toko-1.png") menjadi URL lengkap; null bila belum ada foto. */
export const alamatFoto = (jalur: string | null) => (!jalur ? null : /^https?:\/\//.test(jalur) ? jalur : `${BACKEND_ORIGIN}${jalur}`);

/** Foto unggahan datang dari backend ("/uploads/...") atau sudah berupa URL lengkap cloud storage; foto bawaan ada di /public Next ("/images/..."). */
export const urlFoto = (jalur: string | null) => (jalur?.startsWith("/uploads/") ? `${BACKEND_ORIGIN}${jalur}` : jalur);

/** Pesan galat bila berkas bukan JPG/PNG atau lebih dari 2 MB; null bila layak diunggah. */
export function periksaFoto(berkas: File): string | null {
  if (!["image/jpeg", "image/png"].includes(berkas.type)) return "Foto harus berformat JPG atau PNG.";
  if (berkas.size > BATAS_FOTO_MB * 1024 * 1024) return `Ukuran foto maksimal ${BATAS_FOTO_MB} MB.`;
  return null;
}

/** Berkas → teks base64 (tanpa awalan data:). */
export function keBase64(berkas: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const baca = new FileReader();
    baca.onload = () => resolve(String(baca.result).split(",")[1] ?? "");
    baca.onerror = () => reject(baca.error);
    baca.readAsDataURL(berkas);
  });
}
