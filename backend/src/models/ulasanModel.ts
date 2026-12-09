import type { RowDataPacket } from "mysql2";
import pool from "../db";

export interface RatingSaya {
  rating: number;
  komentar: string | null;
}

export interface RingkasanRating {
  rating: number | null;
  jumlahUlasan: number;
}

export interface UlasanRow extends RowDataPacket {
  id: number;
  toko_id: number;
  toko: string;
  pembeli_id: number;
  pembeli: string;
  email: string | null;
  rating: number;
  komentar: string | null;
  dibuat_pada: Date;
  diubah_pada: Date;
}

/** Ringkasan ulasan satu toko (atau seluruh toko): rata-rata, jumlah, dan sebaran per bintang. */
export interface StatistikUlasan {
  rating: number | null;
  jumlah: number;
  perBintang: Record<"1" | "2" | "3" | "4" | "5", number>;
}

/** Model tabel `ulasan_toko`. Satu pembeli satu rating per toko. */
export const UlasanModel = {
  /** Daftar ulasan terbaru, beserta nama toko dan pembeli. tokoId null = semua toko. */
  async daftar(tokoId: number | null, limit = 200): Promise<UlasanRow[]> {
    const [rows] = await pool.query<UlasanRow[]>(
      `SELECT r.id, r.toko_id, t.nama AS toko, r.user_id AS pembeli_id, u.nama AS pembeli, u.email,
              r.rating, r.komentar, r.dibuat_pada, r.diubah_pada
         FROM ulasan_toko r
         JOIN toko t ON t.id = r.toko_id
         JOIN users u ON u.id = r.user_id
        WHERE (? IS NULL OR r.toko_id = ?)
        ORDER BY r.diubah_pada DESC, r.id DESC
        LIMIT ?`,
      [tokoId, tokoId, limit],
    );
    return rows;
  },

  async statistik(tokoId: number | null): Promise<StatistikUlasan> {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT rating, COUNT(*) AS n FROM ulasan_toko WHERE (? IS NULL OR toko_id = ?) GROUP BY rating",
      [tokoId, tokoId],
    );
    const perBintang = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
    let jumlah = 0;
    let total = 0;
    for (const r of rows) {
      const n = Number(r.n);
      perBintang[String(r.rating) as keyof typeof perBintang] = n;
      jumlah += n;
      total += Number(r.rating) * n;
    }
    return { rating: jumlah > 0 ? Math.round((total / jumlah) * 10) / 10 : null, jumlah, perBintang };
  },

  /** Menyimpan rating; bila pembeli sudah pernah memberi rating pada toko ini, rating lama diganti. */
  async simpan(tokoId: number, userId: number, rating: number, komentar: string | null): Promise<void> {
    await pool.query(
      `INSERT INTO ulasan_toko (toko_id, user_id, rating, komentar) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE rating = VALUES(rating), komentar = VALUES(komentar)`,
      [tokoId, userId, rating, komentar],
    );
  },

  async milikPembeli(tokoId: number, userId: number): Promise<RatingSaya | null> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT rating, komentar FROM ulasan_toko WHERE toko_id = ? AND user_id = ? LIMIT 1", [tokoId, userId]);
    return rows[0] ? { rating: Number(rows[0].rating), komentar: rows[0].komentar } : null;
  },

  async ringkasan(tokoId: number): Promise<RingkasanRating> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT AVG(rating) AS rata, COUNT(*) AS n FROM ulasan_toko WHERE toko_id = ?", [tokoId]);
    const n = Number(rows[0].n);
    return { rating: n > 0 ? Math.round(Number(rows[0].rata) * 10) / 10 : null, jumlahUlasan: n };
  },
};
