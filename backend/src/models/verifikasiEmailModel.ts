import type { RowDataPacket } from "mysql2";
import pool from "../db";

export interface KodeTersimpan {
  kodeHash: string;
  /** true bila sudah lewat batas waktu */
  kedaluwarsa: boolean;
  percobaan: number;
  /** Detik sejak kode terakhir dikirim */
  detikSejakKirim: number;
  /** Jumlah pengiriman dalam jendela satu jam terakhir */
  kirimJam: number;
}

/** Model tabel `verifikasi_email`. Hanya berisi akses database. */
export const VerifikasiEmailModel = {
  /** Menyimpan kode baru (menimpa yang lama), mereset percobaan, dan menghitung pengiriman dalam jendela satu jam. */
  async simpan(userId: number, kodeHash: string, menitBerlaku: number): Promise<void> {
    await pool.query(
      `INSERT INTO verifikasi_email (user_id, kode_hash, kedaluwarsa_pada, percobaan, dikirim_pada, kirim_jam, jendela_mulai)
       VALUES (?, ?, NOW() + INTERVAL ? MINUTE, 0, NOW(), 1, NOW())
       ON DUPLICATE KEY UPDATE
         kode_hash = VALUES(kode_hash),
         kedaluwarsa_pada = VALUES(kedaluwarsa_pada),
         percobaan = 0,
         dikirim_pada = NOW(),
         kirim_jam = IF(jendela_mulai > NOW() - INTERVAL 1 HOUR, kirim_jam + 1, 1),
         jendela_mulai = IF(jendela_mulai > NOW() - INTERVAL 1 HOUR, jendela_mulai, NOW())`,
      [userId, kodeHash, menitBerlaku],
    );
  },

  async ambil(userId: number): Promise<KodeTersimpan | undefined> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT kode_hash, kedaluwarsa_pada < NOW() AS kedaluwarsa, percobaan,
              TIMESTAMPDIFF(SECOND, dikirim_pada, NOW()) AS detik,
              IF(jendela_mulai > NOW() - INTERVAL 1 HOUR, kirim_jam, 0) AS kirim_jam
         FROM verifikasi_email WHERE user_id = ?`,
      [userId],
    );
    const r = rows[0];
    return r ? { kodeHash: r.kode_hash, kedaluwarsa: Boolean(r.kedaluwarsa), percobaan: r.percobaan, detikSejakKirim: Number(r.detik), kirimJam: Number(r.kirim_jam) } : undefined;
  },

  async tambahPercobaan(userId: number): Promise<void> {
    await pool.query("UPDATE verifikasi_email SET percobaan = percobaan + 1 WHERE user_id = ?", [userId]);
  },

  async hapus(userId: number): Promise<void> {
    await pool.query("DELETE FROM verifikasi_email WHERE user_id = ?", [userId]);
  },
};
