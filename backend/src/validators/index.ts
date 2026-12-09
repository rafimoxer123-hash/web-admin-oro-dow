import { KATEGORI_PRODUK, STATUS_PESANAN, type KategoriProduk, type StatusPesanan } from "../types";
import { METODE_BAYAR, METODE_GOPAY_LAMA, type MetodeBayar } from "../config";
import { KURIR_KODE, LAYANAN_KURIR, type KurirKode, type LayananKurir } from "../types/kurir";

/** Hasil validasi: `errors` berisi satu pesan per kolom yang salah. */
export type Result<T> = { ok: true; data: T } | { ok: false; errors: Record<string, string>; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TELEPON = /^(\+62|62|0)8\d{8,11}$/;

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export const isEmail = (v: string) => v.length <= 120 && EMAIL.test(v);
/** Nomor seluler Indonesia; spasi dan tanda hubung diabaikan. */
export const isTelepon = (v: string) => TELEPON.test(v.replace(/[\s-]/g, ""));
/** Minimal 8 karakter dengan huruf, angka, dan satu karakter khusus (mis. ! @ # $). */
export const isPasswordKuat = (v: string) => v.length >= 8 && v.length <= 72 && /[A-Za-z]/.test(v) && /\d/.test(v) && /[^A-Za-z0-9\s]/.test(v);

// Karakter yang diizinkan pada isian teks; menolak <, >, {, }, ;, =, dan sejenisnya.
const NAMA_USAHA = /^[\p{L}\p{N} .,'&()/-]+$/u;
const NAMA_ORANG = /^[\p{L} .'-]+$/u;
const NOMOR_LAPAK = /^[\p{L}\p{N} /-]+$/u;

function hasil<T>(errors: Record<string, string>, data: T): Result<T> {
  const first = Object.values(errors)[0];
  return first ? { ok: false, errors, message: first } : { ok: true, data };
}

export interface LoginInput {
  email: string;
  password: string;
}

export function validateLogin(body: unknown): Result<LoginInput> {
  const b = (body ?? {}) as Record<string, unknown>;
  const email = str(b.email).toLowerCase();
  const password = typeof b.password === "string" ? b.password : "";
  const errors: Record<string, string> = {};
  if (!email) errors.email = "Email wajib diisi.";
  else if (!isEmail(email)) errors.email = "Format email tidak valid.";
  if (!password) errors.password = "Kata sandi wajib diisi.";
  return hasil(errors, { email, password });
}

export interface RegisterInput {
  toko: string;
  pemilik: string;
  lapak: string;
  email: string;
  telepon: string;
  password: string;
}

export function validateRegister(body: unknown): Result<RegisterInput> {
  const b = (body ?? {}) as Record<string, unknown>;
  const data: RegisterInput = {
    toko: str(b.toko),
    pemilik: str(b.pemilik),
    lapak: str(b.lapak),
    email: str(b.email).toLowerCase(),
    telepon: str(b.telepon),
    password: typeof b.password === "string" ? b.password : "",
  };
  const errors: Record<string, string> = {};
  if (data.toko.length < 3 || data.toko.length > 100) errors.toko = "Nama toko 3–100 karakter.";
  else if (!NAMA_USAHA.test(data.toko)) errors.toko = "Nama toko hanya boleh huruf, angka, spasi, dan . , ' & ( ) / -";
  if (data.pemilik.length < 3 || data.pemilik.length > 100) errors.pemilik = "Nama pemilik 3–100 karakter.";
  else if (!NAMA_ORANG.test(data.pemilik)) errors.pemilik = "Nama pemilik hanya boleh huruf, spasi, dan . ' -";
  if (!data.lapak || data.lapak.length > 50) errors.lapak = "Nomor lapak wajib diisi (maks. 50 karakter).";
  else if (!NOMOR_LAPAK.test(data.lapak)) errors.lapak = "Nomor lapak hanya boleh huruf, angka, spasi, / dan -";
  if (!isEmail(data.email)) errors.email = "Format email tidak valid.";
  if (!isTelepon(data.telepon)) errors.telepon = "Nomor telepon tidak valid (contoh: 0812 3456 7890).";
  if (!isPasswordKuat(data.password)) errors.password = "Kata sandi minimal 8 karakter dengan kombinasi huruf, angka, dan karakter khusus (mis. ! @ #).";
  return hasil(errors, data);
}

export interface ProdukPatch {
  nama?: string;
  kategori?: KategoriProduk;
  aktif?: boolean;
  stok?: number;
  harga?: number;
}

export function validateProdukPatch(body: unknown): Result<ProdukPatch> {
  const b = (body ?? {}) as Record<string, unknown>;
  const data: ProdukPatch = {};
  const errors: Record<string, string> = {};

  if (b.nama !== undefined) {
    const nama = str(b.nama);
    if (nama.length >= 3 && nama.length <= 100) data.nama = nama;
    else errors.nama = "Nama produk 3–100 karakter.";
  }
  if (b.kategori !== undefined) {
    if (KATEGORI_PRODUK.includes(b.kategori as KategoriProduk)) data.kategori = b.kategori as KategoriProduk;
    else errors.kategori = "Kategori tidak valid.";
  }
  if (b.aktif !== undefined) {
    if (typeof b.aktif === "boolean") data.aktif = b.aktif;
    else errors.aktif = "Nilai aktif harus true atau false.";
  }
  for (const kolom of ["stok", "harga"] as const) {
    const v = b[kolom];
    if (v === undefined) continue;
    if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 1_000_000_000) data[kolom] = v;
    else errors[kolom] = `Nilai ${kolom} harus bilangan bulat ≥ 0.`;
  }
  if (Object.keys(errors).length === 0 && Object.keys(data).length === 0) errors.body = "Tidak ada data yang diubah.";
  return hasil(errors, data);
}

export function validateStatusPesanan(value: unknown): Result<StatusPesanan> {
  return STATUS_PESANAN.includes(value as StatusPesanan) ? { ok: true, data: value as StatusPesanan } : { ok: false, errors: { status: "Status tidak valid." }, message: "Status tidak valid." };
}

export function validateIdProduk(value: unknown): Result<number> {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? { ok: true, data: n } : { ok: false, errors: { id: "ID produk tidak valid." }, message: "ID produk tidak valid." };
}

export function validateKodePesanan(value: unknown): Result<string> {
  return typeof value === "string" && /^[A-Za-z0-9-]{1,30}$/.test(value) ? { ok: true, data: value } : { ok: false, errors: { kode: "Kode pesanan tidak valid." }, message: "Kode pesanan tidak valid." };
}

export interface ProdukBaru {
  nama: string;
  kategori: KategoriProduk;
  harga: number;
  stok: number;
}

export function validateProdukBaru(body: unknown): Result<ProdukBaru> {
  const b = (body ?? {}) as Record<string, unknown>;
  const nama = str(b.nama);
  const errors: Record<string, string> = {};
  if (nama.length < 3 || nama.length > 100) errors.nama = "Nama produk 3–100 karakter.";
  if (!KATEGORI_PRODUK.includes(b.kategori as KategoriProduk)) errors.kategori = "Kategori tidak valid.";
  const bulat = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 1_000_000_000;
  if (!bulat(b.harga) || (b.harga as number) < 1) errors.harga = "Harga harus bilangan bulat ≥ 1.";
  if (!bulat(b.stok)) errors.stok = "Stok harus bilangan bulat ≥ 0.";
  return hasil(errors, { nama, kategori: b.kategori as KategoriProduk, harga: b.harga as number, stok: b.stok as number });
}

// ------------------------------ Super admin ------------------------------

export interface TokoEdit {
  nama: string;
  pemilik: string;
  lokasi: string;
  telepon: string;
}

export function validateTokoEdit(body: unknown): Result<TokoEdit> {
  const b = (body ?? {}) as Record<string, unknown>;
  const data: TokoEdit = { nama: str(b.nama), pemilik: str(b.pemilik), lokasi: str(b.lokasi), telepon: str(b.telepon) };
  const errors: Record<string, string> = {};
  if (data.nama.length < 3 || data.nama.length > 100) errors.nama = "Nama toko 3–100 karakter.";
  else if (!NAMA_USAHA.test(data.nama)) errors.nama = "Nama toko hanya boleh huruf, angka, spasi, dan . , ' & ( ) / -";
  if (data.pemilik.length < 3 || data.pemilik.length > 100) errors.pemilik = "Nama pemilik 3–100 karakter.";
  else if (!NAMA_ORANG.test(data.pemilik)) errors.pemilik = "Nama pemilik hanya boleh huruf, spasi, dan . ' -";
  if (!data.lokasi || data.lokasi.length > 50) errors.lokasi = "Nomor lapak wajib diisi (maks. 50 karakter).";
  else if (!NOMOR_LAPAK.test(data.lokasi)) errors.lokasi = "Nomor lapak hanya boleh huruf, angka, spasi, / dan -";
  if (!isTelepon(data.telepon)) errors.telepon = "Nomor telepon tidak valid (contoh: 0812 3456 7890).";
  return hasil(errors, data);
}

export function validateStatusAkun(value: unknown): Result<"menunggu" | "aktif" | "ditangguhkan"> {
  return value === "menunggu" || value === "aktif" || value === "ditangguhkan" ? { ok: true, data: value } : { ok: false, errors: { status: "Status tidak valid." }, message: "Status harus menunggu, aktif, atau ditangguhkan." };
}

export interface AcuanInput {
  kataKunci: string;
  min: number;
  maks: number;
}

export function validateAcuan(body: unknown): Result<AcuanInput> {
  const b = (body ?? {}) as Record<string, unknown>;
  const kataKunci = str(b.kataKunci).toLowerCase().replace(/\s+/g, " ");
  const errors: Record<string, string> = {};
  if (kataKunci.length < 2 || kataKunci.length > 60 || !/^[a-z0-9 ]+$/.test(kataKunci)) errors.kataKunci = "Kata kunci 2–60 karakter (huruf, angka, spasi).";
  const bulat = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 10_000_000;
  if (!bulat(b.min)) errors.min = "Harga minimum harus bilangan bulat 0–10.000.000.";
  if (!bulat(b.maks)) errors.maks = "Harga maksimum harus bilangan bulat 0–10.000.000.";
  else if (bulat(b.min) && b.maks <= b.min) errors.maks = "Harga maksimum harus lebih besar dari minimum.";
  return hasil(errors, { kataKunci, min: b.min as number, maks: b.maks as number });
}

// ------------------------------ Pembeli (aplikasi mobile) ------------------------------

export interface DaftarPembeliInput {
  nama: string;
  email: string;
  telepon: string;
  password: string;
}

export function validateRegisterPembeli(body: unknown): Result<DaftarPembeliInput> {
  const b = (body ?? {}) as Record<string, unknown>;
  const data: DaftarPembeliInput = { nama: str(b.nama), email: str(b.email).toLowerCase(), telepon: str(b.telepon), password: typeof b.password === "string" ? b.password : "" };
  const errors: Record<string, string> = {};
  if (data.nama.length < 3 || data.nama.length > 100) errors.nama = "Nama 3–100 karakter.";
  else if (!NAMA_ORANG.test(data.nama)) errors.nama = "Nama hanya boleh huruf, spasi, dan . ' -";
  if (!isEmail(data.email)) errors.email = "Format email tidak valid.";
  if (!isTelepon(data.telepon)) errors.telepon = "Nomor WhatsApp tidak valid (contoh: 0812 3456 7890).";
  if (!isPasswordKuat(data.password)) errors.password = "Kata sandi minimal 8 karakter dengan kombinasi huruf, angka, dan karakter khusus (mis. ! @ #).";
  return hasil(errors, data);
}

// Alamat dan catatan: huruf, angka, spasi, dan tanda baca umum; menolak < > { } ; = dan sejenisnya.
const TEKS_BEBAS = /^[\p{L}\p{N} .,'&()/#:+-]+$/u;

export interface PesananBaru {
  items: { produkId: number; qty: number }[];
  metode: MetodeBayar;
  alamat: string;
  catatan: string | null;
  /** Titik antar (opsional) untuk dibuka di Google Maps oleh pedagang */
  lat: number | null;
  lng: number | null;
}

export function validatePesananBaru(body: unknown): Result<PesananBaru> {
  const b = (body ?? {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};

  // Item dengan produk yang sama digabung agar stok dihitung sekali
  const gabung = new Map<number, number>();
  if (!Array.isArray(b.items) || b.items.length === 0 || b.items.length > 30) {
    errors.items = "Keranjang kosong atau terlalu banyak item (maks. 30).";
  } else {
    for (const it of b.items as Record<string, unknown>[]) {
      const produkId = Number(it?.produkId);
      const qty = Number(it?.qty);
      if (!Number.isInteger(produkId) || produkId < 1 || !Number.isInteger(qty) || qty < 1 || qty > 50) {
        errors.items = "Setiap item butuh produkId yang valid dan jumlah 1–50.";
        break;
      }
      gabung.set(produkId, (gabung.get(produkId) ?? 0) + qty);
    }
    if ([...gabung.values()].some((q) => q > 50)) errors.items = "Jumlah satu produk maksimal 50.";
  }

  // Nama lama "GoPay Auto-deduct" (aplikasi versi lama) tetap diterima dan disimpan sebagai "GoPay"
  const metode = b.metode === METODE_GOPAY_LAMA ? "GoPay" : b.metode;
  if (!METODE_BAYAR.includes(metode as MetodeBayar)) errors.metode = "Metode pembayaran tidak dikenal.";

  const alamat = str(b.alamat);
  if (alamat.length < 5 || alamat.length > 200) errors.alamat = "Alamat pengiriman 5–200 karakter.";
  else if (!TEKS_BEBAS.test(alamat)) errors.alamat = "Alamat hanya boleh huruf, angka, spasi, dan . , ' & ( ) / # : + -";

  const catatan = str(b.catatan);
  if (catatan.length > 200) errors.catatan = "Catatan maksimal 200 karakter.";
  else if (catatan && !TEKS_BEBAS.test(catatan)) errors.catatan = "Catatan hanya boleh huruf, angka, spasi, dan tanda baca umum.";

  const punyaLat = b.lat !== undefined && b.lat !== null;
  const punyaLng = b.lng !== undefined && b.lng !== null;
  if (punyaLat !== punyaLng || (punyaLat && (!KOORDINAT(b.lat, -90, 90) || !KOORDINAT(b.lng, -180, 180)))) errors.lokasi = "Koordinat lokasi tidak valid.";

  return hasil(errors, {
    items: [...gabung].map(([produkId, qty]) => ({ produkId, qty })),
    metode: metode as MetodeBayar,
    alamat,
    catatan: catatan || null,
    lat: punyaLat && !errors.lokasi ? Math.round((b.lat as number) * 1e6) / 1e6 : null,
    lng: punyaLng && !errors.lokasi ? Math.round((b.lng as number) * 1e6) / 1e6 : null,
  });
}

const JAM = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface InfoToko {
  telepon: string;
  deskripsi: string | null;
  jamBuka: string;
  jamTutup: string;
}

export function validateInfoToko(body: unknown): Result<InfoToko> {
  const b = (body ?? {}) as Record<string, unknown>;
  const data: InfoToko = { telepon: str(b.telepon), deskripsi: str(b.deskripsi) || null, jamBuka: str(b.jamBuka), jamTutup: str(b.jamTutup) };
  const errors: Record<string, string> = {};
  if (!isTelepon(data.telepon)) errors.telepon = "Nomor WhatsApp tidak valid (contoh: 0812 3456 7890).";
  if (data.deskripsi !== null) {
    if (data.deskripsi.length > 300) errors.deskripsi = "Deskripsi maksimal 300 karakter.";
    else if (!TEKS_BEBAS.test(data.deskripsi)) errors.deskripsi = "Deskripsi hanya boleh huruf, angka, spasi, dan tanda baca umum (. , ' & ( ) / # : + -).";
  }
  if (!JAM.test(data.jamBuka)) errors.jamBuka = "Jam buka tidak valid (format 06:00).";
  if (!JAM.test(data.jamTutup)) errors.jamTutup = "Jam tutup tidak valid (format 15:00).";
  else if (!errors.jamBuka && data.jamTutup <= data.jamBuka) errors.jamTutup = "Jam tutup harus setelah jam buka.";
  return hasil(errors, data);
}

export function validateVerifikasiEmail(body: unknown): Result<{ email: string; kode: string }> {
  const b = (body ?? {}) as Record<string, unknown>;
  const email = str(b.email).toLowerCase();
  const kode = str(b.kode);
  const errors: Record<string, string> = {};
  if (!isEmail(email)) errors.email = "Format email tidak valid.";
  if (!/^\d{6}$/.test(kode)) errors.kode = "Kode verifikasi terdiri dari 6 angka.";
  return hasil(errors, { email, kode });
}

export function validateEmailSaja(body: unknown): Result<{ email: string }> {
  const email = str(((body ?? {}) as Record<string, unknown>).email).toLowerCase();
  return isEmail(email) ? { ok: true, data: { email } } : { ok: false, errors: { email: "Format email tidak valid." }, message: "Format email tidak valid." };
}

export function validateResetSandi(body: unknown): Result<{ email: string; kode: string; password: string }> {
  const b = (body ?? {}) as Record<string, unknown>;
  const email = str(b.email).toLowerCase();
  const kode = str(b.kode);
  const password = typeof b.password === "string" ? b.password : "";
  const errors: Record<string, string> = {};
  if (!isEmail(email)) errors.email = "Format email tidak valid.";
  if (!/^\d{6}$/.test(kode)) errors.kode = "Kode terdiri dari 6 angka.";
  if (!isPasswordKuat(password)) errors.password = "Kata sandi minimal 8 karakter dengan kombinasi huruf, angka, dan karakter khusus (mis. ! @ #).";
  return hasil(errors, { email, kode, password });
}

const KOORDINAT = (v: unknown, min: number, maks: number) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= maks;

export interface AlamatInput {
  label: string;
  alamat: string;
  detail: string | null;
  lat: number | null;
  lng: number | null;
  utama: boolean;
}

export function validateAlamatBaru(body: unknown): Result<AlamatInput> {
  const b = (body ?? {}) as Record<string, unknown>;
  const label = str(b.label);
  const alamat = str(b.alamat);
  const detail = str(b.detail);
  const errors: Record<string, string> = {};
  if (label.length < 2 || label.length > 40) errors.label = "Nama alamat 2–40 karakter (mis. Rumah, Kantor).";
  else if (!TEKS_BEBAS.test(label)) errors.label = "Nama alamat hanya boleh huruf, angka, spasi, dan tanda baca umum.";
  if (alamat.length < 5 || alamat.length > 200) errors.alamat = "Alamat 5–200 karakter.";
  else if (!TEKS_BEBAS.test(alamat)) errors.alamat = "Alamat hanya boleh huruf, angka, spasi, dan . , ' & ( ) / # : + -";
  if (detail.length > 160) errors.detail = "Catatan alamat maksimal 160 karakter.";
  else if (detail && !TEKS_BEBAS.test(detail)) errors.detail = "Catatan hanya boleh huruf, angka, spasi, dan tanda baca umum.";

  // Koordinat opsional, tetapi harus berpasangan dan masuk akal
  const punyaLat = b.lat !== undefined && b.lat !== null;
  const punyaLng = b.lng !== undefined && b.lng !== null;
  if (punyaLat !== punyaLng || (punyaLat && (!KOORDINAT(b.lat, -90, 90) || !KOORDINAT(b.lng, -180, 180)))) errors.lokasi = "Koordinat lokasi tidak valid.";

  return hasil(errors, {
    label,
    alamat,
    detail: detail || null,
    lat: punyaLat && !errors.lokasi ? Math.round((b.lat as number) * 1e6) / 1e6 : null,
    lng: punyaLng && !errors.lokasi ? Math.round((b.lng as number) * 1e6) / 1e6 : null,
    utama: b.utama === true,
  });
}

export function validateTokenGoogle(body: unknown): Result<{ idToken: string }> {
  const idToken = str(((body ?? {}) as Record<string, unknown>).idToken);
  return idToken.length >= 20 && idToken.length <= 4096 && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(idToken)
    ? { ok: true, data: { idToken } }
    : { ok: false, errors: { idToken: "Token Google tidak valid." }, message: "Token Google tidak valid." };
}

export interface RatingTokoInput {
  rating: number;
  komentar: string | null;
}

// Komentar ulasan: tanda baca umum termasuk ! dan ?; menolak < > { } ; = dan sejenisnya.
const TEKS_ULASAN = /^[\p{L}\p{N} .,'&()/#:+!?-]+$/u;

/** Rating toko dari pembeli: bilangan bulat 1–5 dan komentar opsional (maks. 300 karakter). */
export function validateRatingToko(body: unknown): Result<RatingTokoInput> {
  const b = (body ?? {}) as Record<string, unknown>;
  const rating = Number(b.rating);
  const komentar = str(b.komentar).replace(/\s+/g, " ");
  const errors: Record<string, string> = {};
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.rating = "Rating harus 1 sampai 5 bintang.";
  if (komentar.length > 300) errors.komentar = "Komentar maksimal 300 karakter.";
  else if (komentar && !TEKS_ULASAN.test(komentar)) errors.komentar = "Komentar hanya boleh huruf, angka, spasi, dan tanda baca umum.";
  return hasil(errors, { rating, komentar: komentar || null });
}

// ---------- Kurir on-demand (GoSend/GrabExpress lewat Biteship) ----------

export interface PanggilKurirInput {
  kurir: KurirKode;
  layanan: LayananKurir;
}

/** POST /api/orders/:kode/kurir  { kurir: "gojek"|"grab", layanan: "instant"|"same_day"|"instant_car" } */
export function validatePanggilKurir(body: unknown): Result<PanggilKurirInput> {
  const b = (body ?? {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};
  if (!KURIR_KODE.includes(b.kurir as KurirKode)) errors.kurir = "Kurir harus gojek atau grab.";
  if (!LAYANAN_KURIR.includes(b.layanan as LayananKurir)) errors.layanan = "Layanan harus instant, same_day, atau instant_car.";
  return hasil(errors, { kurir: b.kurir as KurirKode, layanan: b.layanan as LayananKurir });
}

/** POST /api/orders/:kode/kurir/batal  { alasan?: string (maks. 200 karakter) } */
export function validateBatalKurir(body: unknown): Result<{ alasan: string | null }> {
  const b = (body ?? {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};
  if (b.alasan !== undefined && b.alasan !== null && typeof b.alasan !== "string") errors.alasan = "Alasan pembatalan harus berupa teks.";
  const alasan = str(b.alasan).replace(/\s+/g, " ");
  if (alasan.length > 200) errors.alasan = "Alasan pembatalan maksimal 200 karakter.";
  else if (alasan && !TEKS_ULASAN.test(alasan)) errors.alasan = "Alasan hanya boleh huruf, angka, spasi, dan tanda baca umum.";
  return hasil(errors, { alasan: alasan || null });
}

// ---------- Pencarian alamat (Google Maps) ----------

const ID_TEMPAT = /^[A-Za-z0-9_-]{1,300}$/;
const TOKEN_SESI = /^[A-Za-z0-9_-]{8,64}$/;
const ANGKA_DESIMAL = /^-?\d{1,3}(\.\d{1,15})?$/;
const KARAKTER_KONTROL = /[\u0000-\u001f\u007f]/;

/** Nilai query string tunggal (bukan larik/objek); undefined bila tidak dikirim. */
const satuQuery = (v: unknown): string | undefined | null => (v === undefined ? undefined : typeof v === "string" ? v.trim() : null);

/** Koordinat dari query string; null bila tidak valid atau di luar rentang. */
function koordinatQuery(v: string, min: number, maks: number): number | null {
  if (!ANGKA_DESIMAL.test(v)) return null;
  const n = Number(v);
  return KOORDINAT(n, min, maks) ? n : null;
}

/** Token sesi Places opsional; galat bila dikirim tetapi formatnya salah. */
function sesiQuery(v: unknown, errors: Record<string, string>): string | null {
  const sesi = satuQuery(v);
  if (sesi === undefined || sesi === "") return null;
  if (sesi === null || !TOKEN_SESI.test(sesi)) {
    errors.session = "Token sesi pencarian tidak valid.";
    return null;
  }
  return sesi;
}

export interface GeoAutocompleteInput {
  q: string;
  session: string | null;
  /** Titik bias pencarian (opsional, berpasangan); tanpa nilai memakai lokasi pasar */
  lat: number | null;
  lng: number | null;
}

/** GET /api/geo/autocomplete?q=&session=&lat=&lng= */
export function validateGeoAutocomplete(query: unknown): Result<GeoAutocompleteInput> {
  const b = (query ?? {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const qMentah = satuQuery(b.q);
  const q = (qMentah ?? "").replace(/\s+/g, " ");
  if (!q || q.length > 100) errors.q = "Kata kunci alamat 1–100 karakter.";
  else if (KARAKTER_KONTROL.test(q)) errors.q = "Kata kunci alamat mengandung karakter yang tidak diizinkan.";
  const session = sesiQuery(b.session, errors);

  const latMentah = satuQuery(b.lat);
  const lngMentah = satuQuery(b.lng);
  const punyaLat = latMentah !== undefined && latMentah !== "";
  const punyaLng = lngMentah !== undefined && lngMentah !== "";
  let lat: number | null = null;
  let lng: number | null = null;
  if (punyaLat || punyaLng) {
    lat = punyaLat && latMentah !== null ? koordinatQuery(latMentah, -90, 90) : null;
    lng = punyaLng && lngMentah !== null ? koordinatQuery(lngMentah, -180, 180) : null;
    if (lat === null || lng === null) errors.lokasi = "Koordinat lokasi tidak valid.";
  }
  return hasil(errors, { q, session, lat: errors.lokasi ? null : lat, lng: errors.lokasi ? null : lng });
}

/** GET /api/geo/place/:placeId?session= */
export function validateGeoPlace(placeId: unknown, query: unknown): Result<{ placeId: string; session: string | null }> {
  const errors: Record<string, string> = {};
  const id = typeof placeId === "string" ? placeId.trim() : "";
  if (!ID_TEMPAT.test(id)) errors.placeId = "ID tempat tidak valid.";
  const session = sesiQuery(((query ?? {}) as Record<string, unknown>).session, errors);
  return hasil(errors, { placeId: id, session });
}

/** GET /api/geo/reverse?lat=&lng= */
export function validateGeoReverse(query: unknown): Result<{ lat: number; lng: number }> {
  const b = (query ?? {}) as Record<string, unknown>;
  const latMentah = satuQuery(b.lat);
  const lngMentah = satuQuery(b.lng);
  const lat = typeof latMentah === "string" ? koordinatQuery(latMentah, -90, 90) : null;
  const lng = typeof lngMentah === "string" ? koordinatQuery(lngMentah, -180, 180) : null;
  const errors: Record<string, string> = {};
  if (lat === null || lng === null) errors.lokasi = "Koordinat lokasi tidak valid.";
  return hasil(errors, { lat: lat ?? 0, lng: lng ?? 0 });
}
