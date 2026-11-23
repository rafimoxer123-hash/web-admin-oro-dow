import type { RowDataPacket } from "mysql2";
import pool from "../db";

export interface RingkasanPlatform {
  toko: { total: number; aktif: number; menunggu: number; ditangguhkan: number };
  pengguna: { pedagang: number; admin: number; superadmin: number; pembeli: number };
  pesanan: { total: number; selesai: number; pendapatan: number };
  produk: { total: number; aktif: number };
  ai: { insight7Hari: number; asisten7Hari: number };
  audit24Jam: number;
}

export interface TokoTeratas {
  id: number;
  nama: string;
  pesananSelesai: number;
  pendapatan: number;
}

/** Statistik seluruh pasar untuk super admin. Hanya akses database. */
export const StatistikModel = {
  async ringkasanPlatform(): Promise<RingkasanPlatform> {
    const [[status]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total, COALESCE(SUM(u.status = 'aktif'), 0) AS aktif, COALESCE(SUM(u.status = 'menunggu'), 0) AS menunggu, COALESCE(SUM(u.status = 'ditangguhkan'), 0) AS ditangguhkan
         FROM toko t LEFT JOIN users u ON u.toko_id = t.id AND u.role = 'pedagang'`,
    );
    const [peran] = await pool.query<RowDataPacket[]>("SELECT role, COUNT(*) AS n FROM users GROUP BY role");
    const [[pesanan]] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS total, COALESCE(SUM(status = 'Selesai'), 0) AS selesai, COALESCE(SUM(CASE WHEN status = 'Selesai' THEN total ELSE 0 END), 0) AS pendapatan FROM pesanan");
    const [[produk]] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS total, COALESCE(SUM(aktif = 1), 0) AS aktif FROM produk");
    const [ai] = await pool.query<RowDataPacket[]>("SELECT jenis, COUNT(*) AS n FROM hasil_ai WHERE dibuat_pada >= NOW() - INTERVAL 7 DAY GROUP BY jenis");
    const [[audit]] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM log_audit WHERE dibuat_pada >= NOW() - INTERVAL 1 DAY");

    const jumlahPeran = (r: string) => Number(peran.find((p) => p.role === r)?.n ?? 0);
    const jumlahAi = (j: string) => Number(ai.find((a) => a.jenis === j)?.n ?? 0);
    return {
      toko: { total: Number(status.total), aktif: Number(status.aktif), menunggu: Number(status.menunggu), ditangguhkan: Number(status.ditangguhkan) },
      pengguna: { pedagang: jumlahPeran("pedagang"), admin: jumlahPeran("admin"), superadmin: jumlahPeran("superadmin"), pembeli: jumlahPeran("pembeli") },
      pesanan: { total: Number(pesanan.total), selesai: Number(pesanan.selesai), pendapatan: Number(pesanan.pendapatan) },
      produk: { total: Number(produk.total), aktif: Number(produk.aktif) },
      ai: { insight7Hari: jumlahAi("insight"), asisten7Hari: jumlahAi("faq") },
      audit24Jam: Number(audit.n),
    };
  },

  /** Toko dengan pendapatan (pesanan Selesai) terbesar. */
  async tokoTeratas(limit: number): Promise<TokoTeratas[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT t.id, t.nama, COUNT(o.id) AS pesanan, COALESCE(SUM(o.total), 0) AS pendapatan
         FROM toko t LEFT JOIN pesanan o ON o.toko_id = t.id AND o.status = 'Selesai'
        GROUP BY t.id, t.nama ORDER BY pendapatan DESC, t.id LIMIT ?`,
      [limit],
    );
    return rows.map((r) => ({ id: r.id, nama: r.nama, pesananSelesai: Number(r.pesanan), pendapatan: Number(r.pendapatan) }));
  },
};
