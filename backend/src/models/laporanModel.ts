import type { RowDataPacket } from "mysql2";
import pool from "../db";

export interface MasukRow extends RowDataPacket {
  kode: string;
  metode: string;
  total: number;
  dibuat_pada: Date;
}

export interface KeluarRow extends RowDataPacket {
  id: number;
  keterangan: string;
  kategori: string;
  metode: string;
  jumlah: number;
  tanggal: Date;
}

export interface PesananRingkasRow extends RowDataPacket {
  status: string;
  total: number;
  dibuat_pada: Date;
}

export interface FavoritRow {
  nama: string;
  porsi: number;
  total: number;
  foto: string | null;
}

/**
 * Model untuk bahan laporan: pendapatan dari `pesanan` berstatus Selesai, pengeluaran dari `pengeluaran`.
 * Rentang waktu memakai teks "YYYY-MM-DD HH:MM:SS" (dari, inklusif; sampai, eksklusif). Hanya akses database.
 */
export const LaporanModel = {
  /** Waktu pesanan selesai terakhir dan pengeluaran terakhir milik toko (null bila belum ada). */
  async aktivitasTerakhir(tokoId: number): Promise<{ pesanan: Date | null; pengeluaran: Date | null }> {
    const [[baris]] = await pool.query<RowDataPacket[]>(
      `SELECT (SELECT MAX(dibuat_pada) FROM pesanan WHERE toko_id = ? AND status = 'Selesai') AS pesanan,
              (SELECT MAX(tanggal) FROM pengeluaran WHERE toko_id = ?) AS pengeluaran`,
      [tokoId, tokoId],
    );
    return { pesanan: baris.pesanan instanceof Date ? baris.pesanan : null, pengeluaran: baris.pengeluaran instanceof Date ? baris.pengeluaran : null };
  },

  async pesananTerakhir(tokoId: number): Promise<Date | null> {
    const [[baris]] = await pool.query<RowDataPacket[]>("SELECT MAX(dibuat_pada) AS t FROM pesanan WHERE toko_id = ?", [tokoId]);
    return baris.t instanceof Date ? baris.t : null;
  },

  async totalPendapatan(tokoId: number, dari: string, sampai: string): Promise<number> {
    const [[baris]] = await pool.query<RowDataPacket[]>("SELECT COALESCE(SUM(total), 0) AS n FROM pesanan WHERE toko_id = ? AND status = 'Selesai' AND dibuat_pada >= ? AND dibuat_pada < ?", [tokoId, dari, sampai]);
    return Number(baris.n);
  },

  async totalPengeluaran(tokoId: number, dari: string, sampai: string): Promise<number> {
    const [[baris]] = await pool.query<RowDataPacket[]>("SELECT COALESCE(SUM(jumlah), 0) AS n FROM pengeluaran WHERE toko_id = ? AND tanggal >= ? AND tanggal < ?", [tokoId, dari, sampai]);
    return Number(baris.n);
  },

  async jumlahPesananSelesai(tokoId: number, dari: string, sampai: string): Promise<number> {
    const [[baris]] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM pesanan WHERE toko_id = ? AND status = 'Selesai' AND dibuat_pada >= ? AND dibuat_pada < ?", [tokoId, dari, sampai]);
    return Number(baris.n);
  },

  async pesananSelesai(tokoId: number, dari: string, sampai: string): Promise<MasukRow[]> {
    const [rows] = await pool.query<MasukRow[]>("SELECT kode, metode, total, dibuat_pada FROM pesanan WHERE toko_id = ? AND status = 'Selesai' AND dibuat_pada >= ? AND dibuat_pada < ? ORDER BY dibuat_pada DESC", [tokoId, dari, sampai]);
    return rows;
  },

  async pengeluaran(tokoId: number, dari: string, sampai: string): Promise<KeluarRow[]> {
    const [rows] = await pool.query<KeluarRow[]>("SELECT id, keterangan, kategori, metode, jumlah, tanggal FROM pengeluaran WHERE toko_id = ? AND tanggal >= ? AND tanggal < ? ORDER BY tanggal DESC", [tokoId, dari, sampai]);
    return rows;
  },

  async pengeluaranPerKategori(tokoId: number, dari: string, sampai: string): Promise<{ kategori: string; jumlah: number }[]> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT kategori, SUM(jumlah) AS n FROM pengeluaran WHERE toko_id = ? AND tanggal >= ? AND tanggal < ? GROUP BY kategori", [tokoId, dari, sampai]);
    return rows.map((r) => ({ kategori: r.kategori, jumlah: Number(r.n) }));
  },

  /** Semua pesanan (apa pun statusnya) dalam rentang, untuk menghitung ringkasan harian/mingguan/bulanan. */
  async pesananDalamRentang(tokoId: number, dari: string, sampai: string): Promise<PesananRingkasRow[]> {
    const [rows] = await pool.query<PesananRingkasRow[]>("SELECT status, total, dibuat_pada FROM pesanan WHERE toko_id = ? AND dibuat_pada >= ? AND dibuat_pada < ?", [tokoId, dari, sampai]);
    return rows;
  },

  /** Produk terlaris menurut jumlah porsi pada pesanan Selesai (insight). */
  async terlarisSelesai(tokoId: number, dari: string, sampai: string, limit: number): Promise<{ nama: string; porsi: number; total: number }[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT i.nama, SUM(i.qty) AS porsi, SUM(i.qty * i.harga) AS total
         FROM pesanan_item i JOIN pesanan o ON o.id = i.pesanan_id
        WHERE o.toko_id = ? AND o.status = 'Selesai' AND o.dibuat_pada >= ? AND o.dibuat_pada < ?
        GROUP BY i.nama ORDER BY porsi DESC LIMIT ?`,
      [tokoId, dari, sampai, limit],
    );
    return rows.map((r) => ({ nama: r.nama, porsi: Number(r.porsi), total: Number(r.total) }));
  },

  /** Produk favorit pelanggan (semua status pesanan) beserta fotonya bila produknya ada di etalase. */
  async favorit(tokoId: number, dari: string, sampai: string, limit: number): Promise<FavoritRow[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT i.nama, SUM(i.qty) AS porsi, SUM(i.qty * i.harga) AS total, (SELECT p.foto FROM produk p WHERE p.toko_id = ? AND p.nama = i.nama LIMIT 1) AS foto
         FROM pesanan_item i JOIN pesanan o ON o.id = i.pesanan_id
        WHERE o.toko_id = ? AND o.dibuat_pada >= ? AND o.dibuat_pada < ?
        GROUP BY i.nama ORDER BY porsi DESC, total DESC LIMIT ?`,
      [tokoId, tokoId, dari, sampai, limit],
    );
    return rows.map((r) => ({ nama: r.nama, porsi: Number(r.porsi), total: Number(r.total), foto: r.foto ?? null }));
  },
};
