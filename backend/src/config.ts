import { adalahKeyCloud, penyimpananCloudAktif, urlPublikKey } from "./services/penyimpanan";

/** Domain email resmi akun pengelola dan super admin (bisa diubah lewat STAFF_EMAIL_DOMAIN di .env). */
export const DOMAIN_PENGELOLA = (process.env.STAFF_EMAIL_DOMAIN ?? "pasaroroorodowo.id").toLowerCase();

/** True bila email memakai domain resmi pengelola, mis. "budi@pasaroroorodowo.id". */
export const emailPengelola = (email: string) => email.toLowerCase().endsWith(`@${DOMAIN_PENGELOLA}`);

/** Peran yang termasuk staf (masuk lewat Portal Pengelola). */
export const PERAN_STAF = ["admin", "superadmin"] as const;

/** Alamat publik backend dan web admin; dipakai menyusun URL foto lengkap untuk aplikasi mobile. */
const tanpaGarisAkhir = (u: string) => u.replace(/\/+$/, "");
export const API_PUBLIC_URL = tanpaGarisAkhir(process.env.API_PUBLIC_URL ?? "http://localhost:5000");
export const WEB_PUBLIC_URL = tanpaGarisAkhir(process.env.WEB_PUBLIC_URL ?? "http://localhost:3000");

/**
 * Jalur foto dari database menjadi URL lengkap: unggahan pedagang ("/uploads/...") disajikan backend,
 * sedangkan gambar bawaan ("/images/...") disajikan web admin. Null bila tidak ada foto.
 */
export function urlFotoPublik(jalur: string | null | undefined): string | null {
  if (!jalur) return null;
  if (/^https?:\/\//.test(jalur)) return jalur;
  if (adalahKeyCloud(jalur)) return penyimpananCloudAktif() ? urlPublikKey(jalur) : null; // key cloud -> URL CDN penyimpanan
  return jalur.startsWith("/uploads/") ? `${API_PUBLIC_URL}${jalur}` : `${WEB_PUBLIC_URL}${jalur}`;
}

/** Ongkos kirim tetap per pesanan (Rp), sama dengan yang ditampilkan aplikasi mobile. */
export const ONGKIR = 8000;

/** Metode pembayaran yang diterima; nilainya sama dengan katalog di web admin (lib/paymentMethods.ts). */
export const METODE_BAYAR = ["QRIS", "GoPay Auto-deduct", "BCA VA", "Mandiri VA", "BRI VA", "COD"] as const;
export type MetodeBayar = (typeof METODE_BAYAR)[number];
