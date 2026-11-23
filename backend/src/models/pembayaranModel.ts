import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import pool from "../db";

export type StatusBayar = "menunggu" | "berhasil" | "gagal" | "kedaluwarsa";

interface PembayaranRow extends RowDataPacket {
  pesanan_id: number;
  metode: string;
  jumlah: number;
  status: StatusBayar;
  penyedia: string;
  kode_bayar: string | null;
  kedaluwarsa_pada: Date | null;
  dibayar_pada: Date | null;
}

export interface PembayaranDto {
  metode: string;
  jumlah: number;
  status: StatusBayar;
  /** "manual" sampai terhubung ke payment gateway */
  penyedia: string;
  /** Nomor virtual account, string QR, atau tautan bayar dari gateway; null bila belum ada */
  kodeBayar: string | null;
  kedaluwarsaPada: string | null;
  dibayarPada: string | null;
}

/** Model tabel `pembayaran`. Satu baris per pesanan. Hanya berisi akses database. */
export const PembayaranModel = {
  /** Dipanggil di dalam transaksi pembuatan pesanan, agar pesanan dan tagihannya tersimpan bersamaan. */
  async buat(conn: PoolConnection, p: { pesananId: number; metode: string; jumlah: number }): Promise<void> {
    await conn.query<ResultSetHeader>("INSERT INTO pembayaran (pesanan_id, metode, jumlah) VALUES (?, ?, ?)", [p.pesananId, p.metode, p.jumlah]);
  },

  async untukPesanan(pesananIds: number[]): Promise<Map<number, PembayaranDto>> {
    const hasil = new Map<number, PembayaranDto>();
    if (pesananIds.length === 0) return hasil;
    const [rows] = await pool.query<PembayaranRow[]>(
      "SELECT pesanan_id, metode, jumlah, status, penyedia, kode_bayar, kedaluwarsa_pada, dibayar_pada FROM pembayaran WHERE pesanan_id IN (?)",
      [pesananIds],
    );
    for (const r of rows) {
      hasil.set(r.pesanan_id, {
        metode: r.metode,
        jumlah: r.jumlah,
        status: r.status,
        penyedia: r.penyedia,
        kodeBayar: r.kode_bayar,
        kedaluwarsaPada: r.kedaluwarsa_pada?.toISOString() ?? null,
        dibayarPada: r.dibayar_pada?.toISOString() ?? null,
      });
    }
    return hasil;
  },

  /** Menandai tagihan pesanan (berdasarkan kode pesanan) COD sebagai lunas saat pesanan selesai. */
  async lunasiCod(kode: string, tokoId: number): Promise<void> {
    await pool.query("UPDATE pesanan SET lunas = 1 WHERE kode = ? AND toko_id = ? AND metode = 'COD'", [kode, tokoId]);
    await pool.query(
      `UPDATE pembayaran b JOIN pesanan o ON o.id = b.pesanan_id
          SET b.status = 'berhasil', b.dibayar_pada = NOW()
        WHERE o.kode = ? AND o.toko_id = ? AND o.metode = 'COD' AND b.status = 'menunggu'`,
      [kode, tokoId],
    );
  },
};
