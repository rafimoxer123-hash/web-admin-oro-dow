import type { RowDataPacket } from "mysql2";
import pool from "../db";

export interface TopikFaq {
  id: number;
  kategori: string;
  pertanyaan: string;
  jawaban: string;
}

/** Model tabel `faq`: basis pengetahuan asisten bantuan. Hanya akses database. */
export const FaqModel = {
  async semua(): Promise<TopikFaq[]> {
    const [rows] = await pool.query<(TopikFaq & RowDataPacket)[]>("SELECT id, kategori, pertanyaan, jawaban FROM faq ORDER BY id");
    return rows;
  },
};
