import { adalahKeyCloud, penyimpananCloudAktif, urlPublikKey } from "./services/penyimpanan";
import type { ModeKurir } from "./types/kurir";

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
export const METODE_BAYAR = ["QRIS", "GoPay", "BCA VA", "Mandiri VA", "BRI VA", "COD"] as const;
export type MetodeBayar = (typeof METODE_BAYAR)[number];

/**
 * Nama lama GoPay yang masih mungkin tersimpan di pesanan lama. Diperlakukan sama persis dengan "GoPay";
 * pesanan baru yang mengirim nama ini disimpan sebagai "GoPay".
 */
export const METODE_GOPAY_LAMA = "GoPay Auto-deduct";

// ---------- Google Maps & lokasi pasar ----------

/** Nilai env tanpa spasi dan tanda kutip pembungkus; null bila kosong. */
const teksEnv = (nama: string): string | null => (process.env[nama] ?? "").trim().replace(/^["']|["']$/g, "").trim() || null;

/** Angka desimal dari env bila valid dan dalam rentang; selain itu nilai bawaan. */
function angkaEnv(nama: string, bawaan: number, min: number, maks: number): number {
  const teks = teksEnv(nama);
  if (teks === null || !/^-?\d{1,3}(\.\d+)?$/.test(teks)) return bawaan;
  const nilai = Number(teks);
  return Number.isFinite(nilai) && nilai >= min && nilai <= maks ? nilai : bawaan;
}

/** Bilangan bulat dari env bila valid dan dalam rentang; selain itu nilai bawaan. */
function bulatEnv(nama: string, bawaan: number, min: number, maks: number): number {
  const teks = teksEnv(nama);
  if (teks === null || !/^\d{1,9}$/.test(teks)) return bawaan;
  const nilai = Number(teks);
  return nilai >= min && nilai <= maks ? nilai : bawaan;
}

/**
 * Batas waktu bayar pesanan non-COD dalam menit sejak pesanan dibuat (MIDTRANS_BATAS_BAYAR_MENIT). Bawaan 60;
 * nilai di luar 5–1440 dijepit ke batas terdekat. Lewat batas tanpa dibayar, pesanan dibatalkan otomatis.
 */
export function batasBayarMenit(): number {
  const teks = teksEnv("MIDTRANS_BATAS_BAYAR_MENIT");
  if (teks === null || !/^\d{1,9}$/.test(teks)) return 60;
  return Math.min(1440, Math.max(5, Number(teks)));
}

export interface InfoPasar {
  nama: string;
  alamat: string;
  lat: number;
  lng: number;
}

/** Lokasi bawaan pasar (titik "marketplace" Pasar Oro-Oro Dowo di OpenStreetMap). */
export const PASAR_BAWAAN: InfoPasar = {
  nama: "Pasar Oro-Oro Dowo",
  alamat: "Jl. Guntur No. 20, Oro-Oro Dowo, Klojen, Kota Malang, Jawa Timur 65112",
  lat: -7.9687463,
  lng: 112.6282917,
};

/** Lokasi pasar untuk peta, petunjuk arah, dan pusat pencarian alamat; bisa diubah lewat PASAR_* di .env. */
export function infoPasar(): InfoPasar {
  return {
    nama: (teksEnv("PASAR_NAMA") ?? PASAR_BAWAAN.nama).slice(0, 100),
    alamat: (teksEnv("PASAR_ALAMAT") ?? PASAR_BAWAAN.alamat).slice(0, 200),
    lat: angkaEnv("PASAR_LAT", PASAR_BAWAAN.lat, -90, 90),
    lng: angkaEnv("PASAR_LNG", PASAR_BAWAAN.lng, -180, 180),
  };
}

/**
 * Kunci Maps JavaScript API untuk aplikasi web pembeli. Bukan rahasia (pasti terlihat di browser),
 * jadi wajib dibatasi "HTTP referrers" dan hanya Maps JavaScript API di Google Cloud Console.
 * Null bila belum diatur, atau bila isinya sama dengan kunci server: kunci server tidak boleh ikut
 * terkirim ke publik lewat /api/public/maps-config (salah konfigurasi ini dicatat saat server mulai).
 */
export const kunciMapsBrowser = () => (kunciMapsSamaDenganServer() ? null : teksEnv("GOOGLE_MAPS_BROWSER_KEY"));

/** Kunci server untuk Places API (New) dan Geocoding API. Rahasia: hanya dipakai backend, tidak pernah dikirim ke klien. */
export const kunciMapsServer = () => teksEnv("GOOGLE_MAPS_SERVER_KEY");

/** True bila GOOGLE_MAPS_BROWSER_KEY diisi sama dengan GOOGLE_MAPS_SERVER_KEY (keduanya wajib kunci terpisah). */
export function kunciMapsSamaDenganServer(): boolean {
  const browser = teksEnv("GOOGLE_MAPS_BROWSER_KEY");
  return browser !== null && browser === kunciMapsServer();
}

/**
 * Batas panggilan ke Google per endpoint /api/geo/* (autocomplete, place, reverse) per hari UTC untuk
 * seluruh proses backend. Pengaman tagihan karena endpoint ini publik tanpa login; atur lewat
 * GEO_DAILY_LIMIT (bilangan bulat 1–1.000.000), bawaan 2000.
 */
export const batasHarianGeo = () => bulatEnv("GEO_DAILY_LIMIT", 2000, 1, 1_000_000);

// ---------- Kurir on-demand (GoSend & GrabExpress lewat Biteship) ----------

/** Kunci API Biteship (rahasia, hanya backend): "biteship_test." untuk Testing Mode, "biteship_live." untuk produksi. */
export const kunciBiteship = () => teksEnv("BITESHIP_API_KEY");

/** Nama header dan nilai rahasia webhook Biteship (diatur sama persis di dashboard Biteship). */
export const headerWebhookBiteship = () => teksEnv("BITESHIP_WEBHOOK_HEADER");
export const rahasiaWebhookBiteship = () => teksEnv("BITESHIP_WEBHOOK_SECRET");

/** Detik per langkah status kurir simulasi (confirmed -> allocated -> ... -> delivered); bilangan bulat 1–3600, bawaan 15. */
export const detikLangkahSimulasi = () => bulatEnv("KURIR_SIMULASI_DETIK", 15, 1, 3600);

export const modeProduksi = () => process.env.NODE_ENV === "production";

/**
 * Mode fitur kurir: "biteship" bila BITESHIP_API_KEY diatur; tanpa kunci "simulasi" (tanpa panggilan keluar)
 * di luar production, dan "nonaktif" di production.
 */
export function modeKurir(): ModeKurir {
  if (kunciBiteship()) return "biteship";
  return modeProduksi() ? "nonaktif" : "simulasi";
}
