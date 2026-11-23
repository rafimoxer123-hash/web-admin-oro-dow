import type { ResultSetHeader, RowDataPacket } from "mysql2";
import pool from "../db";

export type JenisHasilAi = "insight" | "faq";
export type StatusHasilAi = "draf" | "disetujui" | "ditolak";

export interface HasilAiRow extends RowDataPacket {
  id: number;
  periode: string | null;
  keluaran: unknown;
  sumber: string;
  status: StatusHasilAi;
  dibuat_pada: Date;
}

export interface HasilAiBaru {
  tokoId: number;
  userId: number;
  jenis: JenisHasilAi;
  periode?: string | null;
  /** Masukan yang dikirim ke AI (sudah dianonimkan) */
  masukan: string;
  /** Keluaran AI yang sudah lolos validasi skema */
  keluaran: unknown;
  /** "gemini:<model>", "aturan-lokal", atau "pencarian-lokal" */
  sumber: string;
}

const KOLOM = "id, periode, keluaran, sumber, status, dibuat_pada";

/** Model tabel `hasil_ai`: penyimpanan keluaran AI yang sudah divalidasi. Hanya akses database. */
export const HasilAiModel = {
  async insightTerbaru(tokoId: number): Promise<HasilAiRow | undefined> {
    const [rows] = await pool.query<HasilAiRow[]>(`SELECT ${KOLOM} FROM hasil_ai WHERE toko_id = ? AND jenis = 'insight' ORDER BY id DESC LIMIT 1`, [tokoId]);
    return rows[0];
  },

  async ambil(id: number): Promise<HasilAiRow> {
    const [rows] = await pool.query<HasilAiRow[]>(`SELECT ${KOLOM} FROM hasil_ai WHERE id = ?`, [id]);
    return rows[0];
  },

  /** Jumlah hasil AI hari ini, untuk pembatasan pemakaian. Salah satu dari `tokoId`/`userId` wajib diisi. */
  async jumlahHariIni(jenis: JenisHasilAi, pemilik: { tokoId: number } | { userId: number }): Promise<number> {
    const [kolom, nilai] = "tokoId" in pemilik ? ["toko_id", pemilik.tokoId] : ["user_id", pemilik.userId];
    const [[baris]] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS n FROM hasil_ai WHERE ${kolom} = ? AND jenis = ? AND dibuat_pada >= CURDATE()`, [nilai, jenis]);
    return Number(baris.n);
  },

  /** @returns id hasil yang baru disimpan */
  async simpan(h: HasilAiBaru): Promise<number> {
    const [hasil] = await pool.query<ResultSetHeader>("INSERT INTO hasil_ai (toko_id, user_id, jenis, periode, masukan, keluaran, sumber) VALUES (?, ?, ?, ?, ?, ?, ?)", [h.tokoId, h.userId, h.jenis, h.periode ?? null, h.masukan, JSON.stringify(h.keluaran), h.sumber]);
    return hasil.insertId;
  },

  /** Verifikasi manual insight milik toko. @returns true bila ada yang berubah */
  async tinjauInsight(id: number, tokoId: number, status: Exclude<StatusHasilAi, "draf">): Promise<boolean> {
    const [hasil] = await pool.query<ResultSetHeader>("UPDATE hasil_ai SET status = ?, ditinjau_pada = NOW() WHERE id = ? AND toko_id = ? AND jenis = 'insight'", [status, id, tokoId]);
    return hasil.affectedRows > 0;
  },
};
