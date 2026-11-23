import { DOMAIN_PENGELOLA } from "@/lib/auth";
import type { LoginPayload, RegisterPayload } from "@/types";

/** Pesan galat per nama kolom; objek kosong berarti valid. */
export type FieldErrors = Partial<Record<string, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TELEPON = /^(\+62|62|0)8\d{8,11}$/;

export const isEmail = (v: string) => v.length <= 120 && EMAIL.test(v);
export const isTelepon = (v: string) => TELEPON.test(v.replace(/[\s-]/g, ""));
export const isPasswordKuat = (v: string) => v.length >= 8 && v.length <= 72 && /[A-Za-z]/.test(v) && /\d/.test(v) && /[^A-Za-z0-9\s]/.test(v);

// Karakter yang diizinkan pada isian teks; menolak <, >, {, }, ;, =, dan sejenisnya.
const NAMA_USAHA = /^[\p{L}\p{N} .,'&()/-]+$/u;
const NAMA_ORANG = /^[\p{L} .'-]+$/u;
const NOMOR_LAPAK = /^[\p{L}\p{N} /-]+$/u;

// Aturan sama dengan backend/src/validators agar pesan di browser dan di server konsisten.
export function validateLogin(p: LoginPayload): FieldErrors {
  const errors: FieldErrors = {};
  if (!p.email) errors.email = "Email wajib diisi.";
  else if (!isEmail(p.email)) errors.email = "Format email tidak valid.";
  if (!p.password) errors.password = "Kata sandi wajib diisi.";
  return errors;
}

/** Login Portal Pengelola: aturan login biasa ditambah wajib email resmi. */
export function validateLoginPengelola(p: LoginPayload): FieldErrors {
  const errors = validateLogin(p);
  if (!errors.email && !p.email.toLowerCase().endsWith(`@${DOMAIN_PENGELOLA}`)) errors.email = `Gunakan email resmi pengelola (@${DOMAIN_PENGELOLA}).`;
  return errors;
}

export function validateRegister(p: RegisterPayload): FieldErrors {
  const errors: FieldErrors = {};
  if (p.toko.length < 3 || p.toko.length > 100) errors.toko = "Nama toko 3–100 karakter.";
  else if (!NAMA_USAHA.test(p.toko)) errors.toko = "Nama toko hanya boleh huruf, angka, spasi, dan . , ' & ( ) / -";
  if (p.pemilik.length < 3 || p.pemilik.length > 100) errors.pemilik = "Nama pemilik 3–100 karakter.";
  else if (!NAMA_ORANG.test(p.pemilik)) errors.pemilik = "Nama pemilik hanya boleh huruf, spasi, dan . ' -";
  if (!p.lapak || p.lapak.length > 50) errors.lapak = "Nomor lapak wajib diisi (maks. 50 karakter).";
  else if (!NOMOR_LAPAK.test(p.lapak)) errors.lapak = "Nomor lapak hanya boleh huruf, angka, spasi, / dan -";
  if (!isEmail(p.email)) errors.email = "Format email tidak valid.";
  if (!isTelepon(p.telepon)) errors.telepon = "Nomor telepon tidak valid (contoh: 0812 3456 7890).";
  if (!isPasswordKuat(p.password)) errors.password = "Kata sandi minimal 8 karakter dengan kombinasi huruf, angka, dan karakter khusus (mis. ! @ #).";
  return errors;
}

export interface ProdukBaruInput {
  nama: string;
  kategori: string;
  harga: number;
  stok: number;
}

export function validateProdukBaru(p: ProdukBaruInput, kategoriValid: readonly string[]): FieldErrors {
  const errors: FieldErrors = {};
  if (p.nama.length < 3 || p.nama.length > 100) errors.nama = "Nama produk 3–100 karakter.";
  if (!kategoriValid.includes(p.kategori)) errors.kategori = "Pilih kategori.";
  if (!Number.isInteger(p.harga) || p.harga < 1) errors.harga = "Harga harus bilangan bulat ≥ 1.";
  if (!Number.isInteger(p.stok) || p.stok < 0) errors.stok = "Stok harus bilangan bulat ≥ 0.";
  return errors;
}

// ------------------------------ Super admin ------------------------------

export interface TokoEditInput {
  nama: string;
  pemilik: string;
  lokasi: string;
  telepon: string;
}

export function validateTokoEdit(p: TokoEditInput): FieldErrors {
  const errors: FieldErrors = {};
  if (p.nama.length < 3 || p.nama.length > 100) errors.nama = "Nama toko 3–100 karakter.";
  else if (!NAMA_USAHA.test(p.nama)) errors.nama = "Nama toko hanya boleh huruf, angka, spasi, dan . , ' & ( ) / -";
  if (p.pemilik.length < 3 || p.pemilik.length > 100) errors.pemilik = "Nama pemilik 3–100 karakter.";
  else if (!NAMA_ORANG.test(p.pemilik)) errors.pemilik = "Nama pemilik hanya boleh huruf, spasi, dan . ' -";
  if (!p.lokasi || p.lokasi.length > 50) errors.lokasi = "Nomor lapak wajib diisi (maks. 50 karakter).";
  else if (!NOMOR_LAPAK.test(p.lokasi)) errors.lokasi = "Nomor lapak hanya boleh huruf, angka, spasi, / dan -";
  if (!isTelepon(p.telepon)) errors.telepon = "Nomor telepon tidak valid (contoh: 0812 3456 7890).";
  return errors;
}

export interface AcuanFormInput {
  kataKunci: string;
  min: number;
  maks: number;
}

export function validateAcuan(p: AcuanFormInput): FieldErrors {
  const errors: FieldErrors = {};
  if (p.kataKunci.length < 2 || p.kataKunci.length > 60 || !/^[a-z0-9 ]+$/.test(p.kataKunci)) errors.kataKunci = "Kata kunci 2–60 karakter (huruf kecil, angka, spasi).";
  const bulat = (v: number) => Number.isInteger(v) && v >= 0 && v <= 10_000_000;
  if (!bulat(p.min)) errors.min = "Harga minimum bilangan bulat 0–10.000.000.";
  if (!bulat(p.maks)) errors.maks = "Harga maksimum bilangan bulat 0–10.000.000.";
  else if (bulat(p.min) && p.maks <= p.min) errors.maks = "Harus lebih besar dari minimum.";
  return errors;
}
