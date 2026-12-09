import type { Request, Response } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { idAkunDariBearer } from "./auth";

// Pembatas jumlah permintaan (express-rate-limit, hitungan di memori proses ini). Hanya aktif di production
// (NODE_ENV=production); di pengembangan semua permintaan lolos. Balasan 429 seragam:
// { status: "error", code: "RATE_LIMITED", message, requestId }.
// /api/geo punya pembatas per IP sendiri (routes/geo.ts) yang juga aktif saat pengembangan.

const bukanProduksi = () => process.env.NODE_ENV !== "production";

function balasan429(pesan: string) {
  return (req: Request, res: Response) => {
    res.status(429).json({ status: "error", code: "RATE_LIMITED", message: pesan, requestId: req.id });
  };
}

const PESAN_UMUM = "Terlalu banyak permintaan. Silakan coba lagi beberapa saat.";

// Jalur relatif terhadap "/api" (req.path di dalam app.use("/api", ...)). Pencocokan jalur Express tidak peka huruf
// besar-kecil dan menerima garis miring di akhir, jadi pola ini juga begitu.
const JALUR_GEO = /^\/geo(?:\/|$)/i;
const JALUR_NOTIFIKASI_MIDTRANS = /^\/public\/payments\/midtrans\/notification\/?$/i;

/**
 * True bila permintaan tidak dihitung pembatas global /api (`jalur` relatif terhadap /api):
 * - /geo/*: punya pembatas per IP sendiri, agar geser peta dan ketikan alamat tidak menghabiskan jatah login dan checkout;
 * - POST /public/payments/midtrans/notification: webhook semua pesanan datang dari alamat Midtrans yang sama
 *   (diamankan signature_key; ditolak 429 berarti status bayar terlambat).
 * Detail pesanan dan cek status bayar pembeli tetap dihitung (per akun, lihat batasGlobal) dan punya pembatas per akun
 * pembeli sendiri (batasStatusPembeli); halaman selesai Midtrans juga dihitung dan punya pembatas per IP sendiri.
 */
export function tanpaBatasGlobal(metode: string, jalur: string): boolean {
  if (JALUR_GEO.test(jalur)) return true;
  return metode.toUpperCase() === "POST" && JALUR_NOTIFIKASI_MIDTRANS.test(jalur);
}

// Endpoint tanpa login: masuk dan daftar dashboard; masuk, daftar, Google, verifikasi, kirim ulang kode, lupa dan atur
// ulang sandi pembeli; /public/*; /health. Jalur tanpa login baru di routes/auth.ts dan routes/buyer.ts harus ditambahkan di sini.
const JALUR_TANPA_LOGIN = /^\/(?:auth\/(?:login|register)|buyer\/(?:register|login|google|verify|resend|forgot|reset)|health)\/?$|^\/public(?:\/|$)/i;

/**
 * True bila `jalur` (relatif terhadap /api) adalah endpoint tanpa login, yang selalu dihitung pembatas global per IP walau
 * permintaannya membawa token sah: token tidak diperiksa di sana, jadi token akun mana pun (akun buatan sendiri, sesi yang
 * sudah logout, atau akun yang ditangguhkan) tidak boleh membuka jatah per akun untuk menebak sandi, mendaftar, atau
 * mengirim email.
 */
export function jalurTanpaLogin(jalur: string): boolean {
  return JALUR_TANPA_LOGIN.test(jalur);
}

/** Jatah pembatas global per 15 menit untuk permintaan bertoken sah ke endpoint yang memakai login, per akun. */
export const BATAS_GLOBAL_AKUN = 1500;
/** Jatah pembatas global per 15 menit untuk permintaan lain (endpoint tanpa login apa pun tokennya, token tidak sah), per IP. */
export const BATAS_GLOBAL_IP = 100;

const akunPermintaan = new WeakMap<Request, number | null>();

/**
 * Id akun untuk kunci pembatas global: dari token Bearer yang sah, kecuali di endpoint tanpa login (jalurTanpaLogin);
 * selain itu null. Diperiksa sekali per permintaan (kunci dan jatah memakai hasil yang sama).
 */
function akunDari(req: Request): number | null {
  let id = akunPermintaan.get(req);
  if (id === undefined) {
    id = jalurTanpaLogin(req.path) ? null : idAkunDariBearer(req.headers.authorization);
    akunPermintaan.set(req, id);
  }
  return id;
}

/**
 * Pembatas umum seluruh /api (kecuali jalur tanpaBatasGlobal), jendela 15 menit:
 * - permintaan bertoken Bearer yang tanda tangannya sah ke endpoint yang memakai login: 1500 per akun. Dashboard
 *   memanggil backend dari server Next (semua pedagang tampak dari satu alamat IP) dan aplikasi pembeli memeriksa status
 *   bayar tiap beberapa detik, jadi hitungan per IP membuat pengguna saling menghabiskan jatah;
 * - selain itu, termasuk endpoint tanpa login (jalurTanpaLogin) walau membawa token: 100 per IP.
 * Token yang tanda tangannya sah tetapi sudah dicabut (logout, akun ditangguhkan) tetap dihitung per akunnya, lalu
 * ditolak autentikasi endpoint itu.
 */
export const batasGlobal = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: (req) => (akunDari(req) !== null ? BATAS_GLOBAL_AKUN : BATAS_GLOBAL_IP),
  keyGenerator: (req) => {
    const id = akunDari(req);
    return id !== null ? `akun:${id}` : ipKeyGenerator(req.ip ?? "");
  },
  skip: (req) => bukanProduksi() || tanpaBatasGlobal(req.method, req.path),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: balasan429(PESAN_UMUM),
});

/**
 * Detail pesanan dan cek status bayar pembeli: 40 permintaan per menit per akun pembeli (gabungan kedua jalur), di atas
 * jatah global per akun. Dipasang setelah requireAuthPembeli; kuncinya id pembeli, bukan alamat IP.
 */
export const batasStatusPembeli = rateLimit({
  windowMs: 60_000,
  limit: 40,
  skip: bukanProduksi,
  keyGenerator: (req) => `pembeli:${req.user?.id ?? 0}`,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: balasan429("Terlalu sering memeriksa status pesanan. Tunggu sebentar, lalu coba lagi."),
});

/** Halaman selesai Midtrans (publik, dibuka browser pembeli setelah membayar): 30 permintaan per menit per IP. */
export const batasHalamanSelesai = rateLimit({
  windowMs: 60_000,
  limit: 30,
  skip: bukanProduksi,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: balasan429(PESAN_UMUM),
});
