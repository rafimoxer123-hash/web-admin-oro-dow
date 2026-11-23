import type { ResultSetHeader, RowDataPacket } from "mysql2";
import pool from "../db";
import { hitungHalaman, likeAman, metaDari, type MetaHalaman } from "../utils/halaman";
import type { StatusAkun } from "./userModel";

/** Baris toko lengkap untuk super admin (data toko + akun pemilik + angka ringkas). */
export interface TokoSuperRow extends RowDataPacket {
  id: number;
  nama: string;
  pemilik: string;
  lokasi: string;
  telepon: string | null;
  foto: string | null;
  dibuat_pada: Date;
  user_id: number | null;
  email: string | null;
  status: StatusAkun | null;
  produk: number;
  pesanan: number;
  pendapatan: number;
  pesanan_terakhir: Date | null;
}

export interface DataToko {
  nama: string;
  pemilik: string;
  lokasi: string;
  telepon: string;
}

const SELECT_TOKO = `SELECT t.id, t.nama, t.pemilik, t.lokasi, t.telepon, t.foto, t.dibuat_pada, u.id AS user_id, u.email, u.status,
        (SELECT COUNT(*) FROM produk p WHERE p.toko_id = t.id) AS produk,
        (SELECT COUNT(*) FROM pesanan o WHERE o.toko_id = t.id) AS pesanan,
        (SELECT COALESCE(SUM(o.total), 0) FROM pesanan o WHERE o.toko_id = t.id AND o.status = 'Selesai') AS pendapatan,
        (SELECT MAX(o.dibuat_pada) FROM pesanan o WHERE o.toko_id = t.id) AS pesanan_terakhir
   FROM toko t LEFT JOIN users u ON u.toko_id = t.id AND u.role = 'pedagang'`;

/** Akses toko oleh super admin: semua toko, apa pun statusnya. Hanya akses database. */
export const TokoSuperModel = {
  async semua(): Promise<TokoSuperRow[]> {
    const [rows] = await pool.query<TokoSuperRow[]>(`${SELECT_TOKO} ORDER BY (u.status = 'menunggu') DESC, t.id DESC`);
    return rows;
  },

  /** Satu halaman toko dengan pencarian (nama, pemilik, email, lokasi) dan filter status akun pemilik. */
  async halaman(o: { page: number; limit: number; q?: string; status?: StatusAkun }): Promise<{ rows: TokoSuperRow[]; meta: MetaHalaman }> {
    const where = ["1 = 1"];
    const params: (string | number)[] = [];
    if (o.status) (where.push("u.status = ?"), params.push(o.status));
    if (o.q) {
      const k = likeAman(o.q);
      where.push("(t.nama LIKE ? OR t.pemilik LIKE ? OR u.email LIKE ? OR t.lokasi LIKE ?)");
      params.push(k, k, k, k);
    }
    const kondisi = where.join(" AND ");
    const [hit] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM toko t LEFT JOIN users u ON u.toko_id = t.id AND u.role = 'pedagang' WHERE ${kondisi}`, params);
    const h = hitungHalaman(Number(hit[0].total), o.page, o.limit);
    const [rows] = await pool.query<TokoSuperRow[]>(`${SELECT_TOKO} WHERE ${kondisi} ORDER BY (u.status = 'menunggu') DESC, t.id DESC LIMIT ? OFFSET ?`, [...params, h.limit, h.offset]);
    return { rows, meta: metaDari(h) };
  },

  /** Hitungan seluruh toko per status untuk kartu ringkasan. */
  async ringkasan(): Promise<{ total: number; aktif: number; menunggu: number; ditangguhkan: number }> {
    const [r] = await pool.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS total, SUM(u.status = 'aktif') AS aktif, SUM(u.status = 'menunggu') AS menunggu, SUM(u.status = 'ditangguhkan') AS ditangguhkan FROM toko t LEFT JOIN users u ON u.toko_id = t.id AND u.role = 'pedagang'",
    );
    return { total: Number(r[0].total), aktif: Number(r[0].aktif ?? 0), menunggu: Number(r[0].menunggu ?? 0), ditangguhkan: Number(r[0].ditangguhkan ?? 0) };
  },

  async ambil(id: number): Promise<TokoSuperRow | undefined> {
    const [rows] = await pool.query<TokoSuperRow[]>(`${SELECT_TOKO} WHERE t.id = ?`, [id]);
    return rows[0];
  },

  /** @returns true bila toko ada */
  async ubahData(id: number, d: DataToko): Promise<boolean> {
    const [hasil] = await pool.query<ResultSetHeader>("UPDATE toko SET nama = ?, pemilik = ?, lokasi = ?, telepon = ? WHERE id = ?", [d.nama, d.pemilik, d.lokasi, d.telepon, id]);
    return hasil.affectedRows > 0;
  },
};
