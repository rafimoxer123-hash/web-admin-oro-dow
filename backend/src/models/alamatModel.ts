import type { ResultSetHeader, RowDataPacket } from "mysql2";
import pool from "../db";

export interface AlamatDto {
  id: number;
  label: string;
  alamat: string;
  detail: string | null;
  lat: number | null;
  lng: number | null;
  utama: boolean;
}

export interface AlamatBaru {
  label: string;
  alamat: string;
  detail: string | null;
  lat: number | null;
  lng: number | null;
}

interface AlamatRow extends RowDataPacket {
  id: number;
  label: string;
  alamat: string;
  detail: string | null;
  lat: string | null;
  lng: string | null;
  utama: number;
}

const toDto = (r: AlamatRow): AlamatDto => ({
  id: r.id,
  label: r.label,
  alamat: r.alamat,
  detail: r.detail,
  lat: r.lat === null ? null : Number(r.lat),
  lng: r.lng === null ? null : Number(r.lng),
  utama: Boolean(r.utama),
});

/** Model tabel `alamat_pembeli`. Semua kueri dibatasi pada pemilik alamat (user_id). */
export const AlamatModel = {
  async daftar(userId: number): Promise<AlamatDto[]> {
    const [rows] = await pool.query<AlamatRow[]>("SELECT id, label, alamat, detail, lat, lng, utama FROM alamat_pembeli WHERE user_id = ? ORDER BY utama DESC, id DESC", [userId]);
    return rows.map(toDto);
  },

  async jumlah(userId: number): Promise<number> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM alamat_pembeli WHERE user_id = ?", [userId]);
    return Number(rows[0].n);
  },

  /** Menambah alamat. Alamat pertama otomatis menjadi utama. @returns id alamat baru */
  async tambah(userId: number, a: AlamatBaru, jadikanUtama: boolean): Promise<number> {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [[n]] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM alamat_pembeli WHERE user_id = ? FOR UPDATE", [userId]);
      const utama = jadikanUtama || Number(n.n) === 0;
      if (utama) await conn.query("UPDATE alamat_pembeli SET utama = 0 WHERE user_id = ?", [userId]);
      const [hasil] = await conn.query<ResultSetHeader>(
        "INSERT INTO alamat_pembeli (user_id, label, alamat, detail, lat, lng, utama) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [userId, a.label, a.alamat, a.detail, a.lat, a.lng, utama ? 1 : 0],
      );
      await conn.commit();
      return hasil.insertId;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  /** @returns false bila alamat bukan milik pengguna */
  async jadikanUtama(userId: number, id: number): Promise<boolean> {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [ada] = await conn.query<RowDataPacket[]>("SELECT id FROM alamat_pembeli WHERE id = ? AND user_id = ? FOR UPDATE", [id, userId]);
      if (ada.length === 0) {
        await conn.rollback();
        return false;
      }
      await conn.query("UPDATE alamat_pembeli SET utama = (id = ?) WHERE user_id = ?", [id, userId]);
      await conn.commit();
      return true;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  /** Menghapus alamat; bila yang dihapus adalah utama, alamat terbaru yang tersisa menjadi utama. @returns false bila bukan milik pengguna */
  async hapus(userId: number, id: number): Promise<boolean> {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [[a]] = await conn.query<RowDataPacket[]>("SELECT utama FROM alamat_pembeli WHERE id = ? AND user_id = ? FOR UPDATE", [id, userId]);
      if (!a) {
        await conn.rollback();
        return false;
      }
      await conn.query("DELETE FROM alamat_pembeli WHERE id = ? AND user_id = ?", [id, userId]);
      if (a.utama) await conn.query("UPDATE alamat_pembeli SET utama = 1 WHERE user_id = ? ORDER BY id DESC LIMIT 1", [userId]);
      await conn.commit();
      return true;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },
};
