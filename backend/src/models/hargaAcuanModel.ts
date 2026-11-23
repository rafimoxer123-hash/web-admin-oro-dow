import type { ResultSetHeader, RowDataPacket } from "mysql2";
import pool from "../db";

export interface HargaAcuanRow extends RowDataPacket {
  id: number;
  kata_kunci: string;
  harga_min: number;
  harga_maks: number;
}

/** Model tabel `harga_acuan`: rentang harga wajar per jenis produk. Hanya akses database. */
export const HargaAcuanModel = {
  async semua(): Promise<HargaAcuanRow[]> {
    const [rows] = await pool.query<HargaAcuanRow[]>("SELECT id, kata_kunci, harga_min, harga_maks FROM harga_acuan ORDER BY kata_kunci");
    return rows;
  },

  /** @returns id baris baru; melempar ER_DUP_ENTRY bila kata kunci sudah ada */
  async tambah(kataKunci: string, min: number, maks: number): Promise<number> {
    const [hasil] = await pool.query<ResultSetHeader>("INSERT INTO harga_acuan (kata_kunci, harga_min, harga_maks) VALUES (?, ?, ?)", [kataKunci, min, maks]);
    return hasil.insertId;
  },

  /** @returns true bila barisnya ada; melempar ER_DUP_ENTRY bila kata kunci bentrok */
  async ubah(id: number, kataKunci: string, min: number, maks: number): Promise<boolean> {
    const [hasil] = await pool.query<ResultSetHeader>("UPDATE harga_acuan SET kata_kunci = ?, harga_min = ?, harga_maks = ? WHERE id = ?", [kataKunci, min, maks, id]);
    return hasil.affectedRows > 0;
  },

  async hapus(id: number): Promise<boolean> {
    const [hasil] = await pool.query<ResultSetHeader>("DELETE FROM harga_acuan WHERE id = ?", [id]);
    return hasil.affectedRows > 0;
  },
};
