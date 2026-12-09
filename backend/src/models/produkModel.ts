import type { ResultSetHeader, RowDataPacket } from "mysql2";
import pool from "../db";
import { hitungHalaman, metaDari } from "../utils/halaman";
import { KATEGORI_PRODUK, STOK_MENIPIS, type KategoriProduk, type ProdukRow } from "../types";

const KOLOM = "id, nama, kategori, harga, stok, aktif, foto";
/** Kolom yang boleh diubah lewat `ubah` (nama kolom tidak pernah berasal dari masukan pengguna). */
const KOLOM_BOLEH_UBAH = ["nama", "kategori", "harga", "stok", "aktif", "foto"] as const;

export interface ProdukBaruData {
  tokoId: number;
  nama: string;
  kategori: KategoriProduk;
  harga: number;
  stok: number;
  foto: string | null;
}

export type Perubahan = Partial<Record<(typeof KOLOM_BOLEH_UBAH)[number], string | number | boolean>>;

export interface StatistikProdukData {
  total: number;
  aktif: number;
  habis: number;
  menipis: number;
  perKategori: Record<string, number>;
}

export interface OpsiHalamanProduk {
  page: number;
  limit: number;
  query?: string;
  kategori?: KategoriProduk;
  ketersediaan?: "Aktif" | "Nonaktif" | "Stok habis";
}

export interface HalamanProduk {
  data: ProdukRow[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

/** Model tabel `produk`. Hanya berisi akses database. */
export const ProdukModel = {
  async semua(tokoId: number): Promise<ProdukRow[]> {
    const [rows] = await pool.query<ProdukRow[]>(
      `SELECT ${KOLOM} FROM produk WHERE toko_id = ? ORDER BY dibuat_pada DESC, id DESC`,
      [tokoId],
    );
    return rows;
  },

  async halaman(tokoId: number, opsi: OpsiHalamanProduk): Promise<HalamanProduk> {
    const where = ["toko_id = ?"];
    const params: (string | number)[] = [tokoId];
    if (opsi.query) {
      where.push("nama LIKE ?");
      params.push(`%${opsi.query.replace(/[\\%_]/g, "\\$&")}%`);
    }
    if (opsi.kategori) {
      where.push("kategori = ?");
      params.push(opsi.kategori);
    }
    if (opsi.ketersediaan === "Aktif") where.push("aktif = 1");
    if (opsi.ketersediaan === "Nonaktif") where.push("aktif = 0");
    if (opsi.ketersediaan === "Stok habis") where.push("stok = 0");

    const kondisi = where.join(" AND ");
    const [jumlah] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM produk WHERE ${kondisi}`, params);
    const total = Number(jumlah[0].total);
    const totalPages = Math.max(1, Math.ceil(total / opsi.limit));
    const page = Math.min(opsi.page, totalPages);
    const [rows] = await pool.query<ProdukRow[]>(
      `SELECT ${KOLOM} FROM produk WHERE ${kondisi} ORDER BY dibuat_pada DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, opsi.limit, (page - 1) * opsi.limit],
    );
    return { data: rows, meta: { page, limit: opsi.limit, total, totalPages } };
  },

  async cari(id: number, tokoId: number): Promise<ProdukRow | undefined> {
    const [rows] = await pool.query<ProdukRow[]>(`SELECT ${KOLOM} FROM produk WHERE id = ? AND toko_id = ?`, [id, tokoId]);
    return rows[0];
  },

  async ambil(id: number): Promise<ProdukRow> {
    const [rows] = await pool.query<ProdukRow[]>(`SELECT ${KOLOM} FROM produk WHERE id = ?`, [id]);
    return rows[0];
  },

  /** @returns id produk baru */
  async tambah(d: ProdukBaruData): Promise<number> {
    const [hasil] = await pool.query<ResultSetHeader>(
      "INSERT INTO produk (toko_id, nama, kategori, harga, stok, aktif, foto, dibuat_pada) VALUES (?, ?, ?, ?, ?, 1, ?, NOW())",
      [d.tokoId, d.nama, d.kategori, d.harga, d.stok, d.foto],
    );
    return hasil.insertId;
  },

  /** @returns true bila ada produk milik toko tersebut yang berubah */
  async ubah(id: number, tokoId: number, perubahan: Perubahan): Promise<boolean> {
    const set: string[] = [];
    const params: (string | number)[] = [];
    for (const kolom of KOLOM_BOLEH_UBAH) {
      const nilai = perubahan[kolom];
      if (nilai === undefined) continue;
      set.push(`${kolom} = ?`);
      params.push(typeof nilai === "boolean" ? (nilai ? 1 : 0) : nilai);
    }
    if (set.length === 0) return false;
    const [hasil] = await pool.query<ResultSetHeader>(`UPDATE produk SET ${set.join(", ")} WHERE id = ? AND toko_id = ?`, [...params, id, tokoId]);
    return hasil.affectedRows > 0;
  },

  /** @returns true bila produk milik toko tersebut berhasil dihapus */
  async hapus(id: number, tokoId: number): Promise<boolean> {
    const [hasil] = await pool.query<ResultSetHeader>("DELETE FROM produk WHERE id = ? AND toko_id = ?", [id, tokoId]);
    return hasil.affectedRows > 0;
  },

  async statistik(tokoId: number): Promise<StatistikProdukData> {
    const [[ringkas]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total, COALESCE(SUM(aktif = 1), 0) AS aktif, COALESCE(SUM(stok = 0), 0) AS habis,
              COALESCE(SUM(stok > 0 AND stok <= ?), 0) AS menipis
         FROM produk WHERE toko_id = ?`,
      [STOK_MENIPIS, tokoId],
    );
    const [perKategori] = await pool.query<RowDataPacket[]>("SELECT kategori, COUNT(*) AS n FROM produk WHERE toko_id = ? GROUP BY kategori", [tokoId]);

    const jumlah: Record<string, number> = { Semua: Number(ringkas.total) };
    for (const k of KATEGORI_PRODUK) jumlah[k] = Number(perKategori.find((r) => r.kategori === k)?.n ?? 0);
    return { total: Number(ringkas.total), aktif: Number(ringkas.aktif), habis: Number(ringkas.habis), menipis: Number(ringkas.menipis), perKategori: jumlah };
  },

  async jumlahAktif(tokoId: number): Promise<number> {
    const [[baris]] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM produk WHERE toko_id = ? AND aktif = 1", [tokoId]);
    return Number(baris.n);
  },

  /** Produk aktif yang stoknya menipis (untuk insight). */
  async stokMenipis(tokoId: number, batas: number, limit: number): Promise<{ nama: string; stok: number }[]> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT nama, stok FROM produk WHERE toko_id = ? AND aktif = 1 AND stok <= ? ORDER BY stok LIMIT ?", [tokoId, batas, limit]);
    return rows.map((r) => ({ nama: r.nama, stok: Number(r.stok) }));
  },

  /** Satu halaman menu untuk pembeli (produk aktif), dengan filter kategori. */
  async halamanAktifPublik(tokoId: number, kategori: KategoriProduk | undefined, page: number, limit: number): Promise<{ rows: RowDataPacket[]; meta: { page: number; limit: number; total: number; totalPages: number } }> {
    const params: (number | string)[] = [tokoId];
    let kondisi = "toko_id = ? AND aktif = 1";
    if (kategori) {
      kondisi += " AND kategori = ?";
      params.push(kategori);
    }
    const [hit] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM produk WHERE ${kondisi}`, params);
    const h = hitungHalaman(Number(hit[0].total), page, limit);
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, nama, kategori, harga, stok, foto FROM produk WHERE ${kondisi} ORDER BY dibuat_pada DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, h.limit, h.offset],
    );
    return { rows, meta: metaDari(h) };
  },

  /** Menu untuk pembeli: hanya produk yang diaktifkan pedagang. */
  async aktifPublik(tokoId: number, kategori?: KategoriProduk): Promise<RowDataPacket[]> {
    const params: (number | string)[] = [tokoId];
    let sql = "SELECT id, nama, kategori, harga, stok, foto FROM produk WHERE toko_id = ? AND aktif = 1";
    if (kategori) {
      sql += " AND kategori = ?";
      params.push(kategori);
    }
    const [rows] = await pool.query<RowDataPacket[]>(`${sql} ORDER BY dibuat_pada DESC, id DESC`, params);
    return rows;
  },
};