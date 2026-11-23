import type { Request } from "express";
import { integerQuery } from "../controllers/helpers";

/** Keterangan halaman yang dikirim bersama data; dipakai tampilan untuk membuat navigasi halaman. */
export interface MetaHalaman {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type PermintaanHalaman = { ok: true; aktif: false } | { ok: true; aktif: true; page: number; limit: number } | { ok: false; message: string };

/**
 * Membaca ?page= dan ?limit= dari query. Pagination hanya aktif bila `page` atau `limit` dikirim,
 * sehingga pemanggil lama yang tidak mengirimnya tetap menerima daftar utuh seperti sebelumnya.
 * @param limitBawaan jumlah data per halaman bila `limit` tidak dikirim
 * @param limitMaks batas atas `limit` agar satu permintaan tidak menarik terlalu banyak data
 */
export function bacaHalaman(query: Request["query"], limitBawaan = 10, limitMaks = 100): PermintaanHalaman {
  if (query.page === undefined && query.limit === undefined) return { ok: true, aktif: false };
  const page = integerQuery(query.page, 1, 1, 1_000_000);
  const limit = integerQuery(query.limit, limitBawaan, 1, limitMaks);
  if (page === null) return { ok: false, message: "Halaman harus bilangan bulat positif." };
  if (limit === null) return { ok: false, message: `Jumlah data per halaman harus bilangan bulat 1–${limitMaks}.` };
  return { ok: true, aktif: true, page, limit };
}

/** Menghitung total halaman dan menjepit nomor halaman ke rentang yang ada (halaman terlalu besar → halaman terakhir). */
export function hitungHalaman(total: number, page: number, limit: number): MetaHalaman & { offset: number } {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const halaman = Math.min(page, totalPages);
  return { page: halaman, limit, total, totalPages, offset: (halaman - 1) * limit };
}

/** Meta tanpa offset, siap dikirim ke klien. */
export const metaDari = ({ page, limit, total, totalPages }: MetaHalaman): MetaHalaman => ({ page, limit, total, totalPages });

/** Teks pencarian aman untuk LIKE: karakter khusus (% _ \) dianggap huruf biasa. */
export const likeAman = (q: string) => `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`;

/** Mengambil ?q= sebagai teks pendek (maks. 60 karakter); kosong bila tidak ada. */
export const bacaKataKunci = (nilai: unknown): string => (typeof nilai === "string" ? nilai.trim().slice(0, 60) : "");

/** Membaca satu nilai query yang harus salah satu dari `daftar`. undefined = tidak dikirim; null = nilai tidak dikenal. */
export function bacaPilihan<T extends string>(nilai: unknown, daftar: readonly T[]): T | undefined | null {
  if (nilai === undefined || nilai === "") return undefined;
  return typeof nilai === "string" && (daftar as readonly string[]).includes(nilai) ? (nilai as T) : null;
}
