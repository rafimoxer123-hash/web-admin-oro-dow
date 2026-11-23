import type { RowDataPacket } from "mysql2";
import pool from "../db";
import { hitungHalaman, likeAman, metaDari, type MetaHalaman } from "../utils/halaman";

export interface BarisAudit {
  id: number;
  pelaku: string | null;
  peran: string | null;
  aksi: string;
  objek: string;
  objekId: number | null;
  detail: string | null;
  /** ISO 8601 */
  waktu: string;
}

/** Model tabel `log_audit`: jejak aktivitas penting. Hanya akses database. */
export const LogAuditModel = {
  async catat(userId: number | null, aksi: string, objek: string, objekId: number | null, detail: string | null): Promise<void> {
    await pool.query("INSERT INTO log_audit (user_id, aksi, objek, objek_id, detail) VALUES (?, ?, ?, ?, ?)", [userId, aksi, objek, objekId, detail?.slice(0, 255) ?? null]);
  },

  /** Satu halaman log (terbaru dulu) dengan pencarian pelaku, aksi, objek, atau detail. */
  async halaman(o: { page: number; limit: number; q?: string }): Promise<{ rows: BarisAudit[]; meta: MetaHalaman }> {
    const params: string[] = [];
    let kondisi = "1 = 1";
    if (o.q) {
      const k = likeAman(o.q);
      const kAksi = likeAman(o.q.replace(/\s+/g, "_")); // aksi memakai garis bawah, tampilan memakai spasi
      kondisi = "(u.nama LIKE ? OR a.aksi LIKE ? OR a.objek LIKE ? OR a.detail LIKE ?)";
      params.push(k, kAksi, k, k);
    }
    const [hit] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM log_audit a LEFT JOIN users u ON u.id = a.user_id WHERE ${kondisi}`, params);
    const h = hitungHalaman(Number(hit[0].total), o.page, o.limit);
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.id, u.nama AS pelaku, u.role AS peran, a.aksi, a.objek, a.objek_id, a.detail, a.dibuat_pada
         FROM log_audit a LEFT JOIN users u ON u.id = a.user_id
        WHERE ${kondisi}
        ORDER BY a.id DESC LIMIT ? OFFSET ?`,
      [...params, h.limit, h.offset],
    );
    return { rows: rows.map((r) => ({ id: r.id, pelaku: r.pelaku, peran: r.peran, aksi: r.aksi, objek: r.objek, objekId: r.objek_id, detail: r.detail, waktu: r.dibuat_pada.toISOString() })), meta: metaDari(h) };
  },

  /** Catatan terbaru beserta nama dan peran pelakunya (untuk super admin). */
  async terbaru(limit: number): Promise<BarisAudit[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.id, u.nama AS pelaku, u.role AS peran, a.aksi, a.objek, a.objek_id, a.detail, a.dibuat_pada
         FROM log_audit a LEFT JOIN users u ON u.id = a.user_id
        ORDER BY a.id DESC LIMIT ?`,
      [limit],
    );
    return rows.map((r) => ({ id: r.id, pelaku: r.pelaku, peran: r.peran, aksi: r.aksi, objek: r.objek, objekId: r.objek_id, detail: r.detail, waktu: r.dibuat_pada.toISOString() }));
  },
};
