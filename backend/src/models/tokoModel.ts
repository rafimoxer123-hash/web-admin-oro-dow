import type { RowDataPacket } from "mysql2";
import pool from "../db";
import { hitungHalaman, likeAman, metaDari, type MetaHalaman } from "../utils/halaman";

export interface TokoRow extends RowDataPacket {
  nama: string;
  pemilik: string;
  lokasi: string;
  telepon: string | null;
  deskripsi: string | null;
  jam_buka: string;
  jam_tutup: string;
  foto: string | null;
}

/** Identitas toko yang bisa diubah pedagang. */
export interface IdentitasToko {
  telepon: string;
  deskripsi: string | null;
  jamBuka: string;
  jamTutup: string;
}

/** Baris toko untuk pembeli: tanpa email pemilik. */
export interface TokoPublikRow extends RowDataPacket {
  id: number;
  nama: string;
  lokasi: string;
  foto: string | null;
  telepon: string | null;
  pemilik: string;
  deskripsi: string | null;
  jam_buka: string;
  jam_tutup: string;
  dibuat_pada: Date;
  produk: number;
  rating: string | null;
  ulasan: number;
}

// Toko "publik" = toko yang akun pedagangnya sudah diverifikasi pengelola
const SELECT_TOKO_PUBLIK = `SELECT t.id, t.nama, t.lokasi, t.foto, t.telepon, t.pemilik, t.deskripsi, t.jam_buka, t.jam_tutup, t.dibuat_pada,
        (SELECT COUNT(*) FROM produk p WHERE p.toko_id = t.id AND p.aktif = 1) AS produk,
        (SELECT AVG(r.rating) FROM ulasan_toko r WHERE r.toko_id = t.id) AS rating,
        (SELECT COUNT(*) FROM ulasan_toko r WHERE r.toko_id = t.id) AS ulasan
   FROM toko t
  WHERE EXISTS (SELECT 1 FROM users u WHERE u.toko_id = t.id AND u.role = 'pedagang' AND u.status = 'aktif')`;

/** Model tabel `toko`. Hanya berisi akses database. */
export const TokoModel = {
  async profil(tokoId: number): Promise<TokoRow | undefined> {
    const [rows] = await pool.query<TokoRow[]>("SELECT nama, pemilik, lokasi, telepon, deskripsi, jam_buka, jam_tutup, foto FROM toko WHERE id = ? LIMIT 1", [tokoId]);
    return rows[0];
  },

  async ubahIdentitas(tokoId: number, d: IdentitasToko): Promise<void> {
    await pool.query("UPDATE toko SET telepon = ?, deskripsi = ?, jam_buka = ?, jam_tutup = ? WHERE id = ?", [d.telepon, d.deskripsi, d.jamBuka, d.jamTutup, tokoId]);
  },

  async ubahFoto(tokoId: number, alamat: string): Promise<void> {
    await pool.query("UPDATE toko SET foto = ? WHERE id = ?", [alamat, tokoId]);
  },

  async daftarPublik(kataKunci: string): Promise<TokoPublikRow[]> {
    const [rows] = await pool.query<TokoPublikRow[]>(`${SELECT_TOKO_PUBLIK} AND t.nama LIKE ? ORDER BY t.nama`, [`%${kataKunci.replace(/[%_]/g, "")}%`]);
    return rows;
  },

  /** Satu halaman toko yang sudah diverifikasi, urut nama, dengan pencarian nama toko. */
  async halamanPublik(kataKunci: string, page: number, limit: number): Promise<{ rows: TokoPublikRow[]; meta: MetaHalaman }> {
    const k = likeAman(kataKunci);
    const aktif = "EXISTS (SELECT 1 FROM users u WHERE u.toko_id = t.id AND u.role = 'pedagang' AND u.status = 'aktif')";
    const [hit] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM toko t WHERE ${aktif} AND t.nama LIKE ?`, [k]);
    const h = hitungHalaman(Number(hit[0].total), page, limit);
    const [rows] = await pool.query<TokoPublikRow[]>(`${SELECT_TOKO_PUBLIK} AND t.nama LIKE ? ORDER BY t.nama, t.id LIMIT ? OFFSET ?`, [k, h.limit, h.offset]);
    return { rows, meta: metaDari(h) };
  },

  async publikById(id: number): Promise<TokoPublikRow | undefined> {
    const [rows] = await pool.query<TokoPublikRow[]>(`${SELECT_TOKO_PUBLIK} AND t.id = ?`, [id]);
    return rows[0];
  },
};
