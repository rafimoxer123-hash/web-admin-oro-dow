import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import pool from "../db";
import type { DataPembayaran } from "../services/pembayaranStatus";
import type { StatusBayar, StatusPesanan } from "../types";

export type { StatusBayar } from "../types";
export type { PembayaranDto } from "../services/pembayaranStatus";

export interface PembayaranRow extends RowDataPacket, DataPembayaran {
  pesanan_id: number;
}

/** Data pesanan yang dibutuhkan alur pembayaran. */
export interface PesananBayarRow extends RowDataPacket {
  id: number;
  kode: string;
  toko_id: number;
  pembeli_id: number | null;
  pembeli: string;
  metode: string;
  lunas: number;
  status: StatusPesanan;
  total: number;
  ongkir: number;
}

/** Pesanan beserta tagihannya (null bila pesanan belum punya baris pembayaran). */
export interface PesananDanBayar {
  pesanan: PesananBayarRow;
  bayar: PembayaranRow | null;
}

/** Perubahan tagihan dari hasil Midtrans (lihat terapkanHasil di services/pembayaran.ts). */
export interface PerubahanBayar {
  status: StatusBayar;
  /** Waktu lunas bila baru saja lunas (dipakai hanya bila dibayar_pada masih kosong); null = bukan baru lunas */
  dibayarPada: Date | null;
  /** Null = tidak diubah */
  jenisBayar: string | null;
  idTransaksi: string | null;
  perluRefund: boolean;
  /** Null = tidak diubah */
  referensi: string | null;
  disinkronPada: Date;
}

const KOLOM = "pesanan_id, metode, jumlah, status, penyedia, referensi, kode_bayar, kedaluwarsa_pada, dibayar_pada, id_transaksi, jenis_bayar, percobaan, disinkron_pada, perlu_refund";
const KOLOM_PESANAN = "id, kode, toko_id, pembeli_id, pembeli, metode, lunas, status, total, ongkir";

type Penghubung = Pick<PoolConnection, "query">;

async function bacaPesananDanBayar(conn: Penghubung, pesananId: number, kunci: boolean): Promise<PesananDanBayar | null> {
  const akhiran = kunci ? " FOR UPDATE" : "";
  // Urutan kunci selalu pesanan lalu pembayaran (lalu produk saat stok dikembalikan) agar tidak saling mengunci
  const [pesanan] = await conn.query<PesananBayarRow[]>(`SELECT ${KOLOM_PESANAN} FROM pesanan WHERE id = ?${akhiran}`, [pesananId]);
  if (!pesanan[0]) return null;
  const [bayar] = await conn.query<PembayaranRow[]>(`SELECT ${KOLOM} FROM pembayaran WHERE pesanan_id = ?${akhiran}`, [pesananId]);
  return { pesanan: pesanan[0], bayar: bayar[0] ?? null };
}

/** Model tabel `pembayaran`. Satu baris per pesanan. Hanya berisi akses database. */
export const PembayaranModel = {
  /** Dipanggil di dalam transaksi pembuatan pesanan, agar pesanan dan tagihannya tersimpan bersamaan. */
  async buat(conn: Penghubung, p: { pesananId: number; metode: string; jumlah: number; kedaluwarsaPada: Date | null }): Promise<void> {
    await conn.query<ResultSetHeader>("INSERT INTO pembayaran (pesanan_id, metode, jumlah, kedaluwarsa_pada) VALUES (?, ?, ?, ?)", [p.pesananId, p.metode, p.jumlah, p.kedaluwarsaPada]);
  },

  async untukPesanan(pesananIds: number[]): Promise<Map<number, PembayaranRow>> {
    const hasil = new Map<number, PembayaranRow>();
    if (pesananIds.length === 0) return hasil;
    const [rows] = await pool.query<PembayaranRow[]>(`SELECT ${KOLOM} FROM pembayaran WHERE pesanan_id IN (?)`, [pesananIds]);
    for (const r of rows) hasil.set(r.pesanan_id, r);
    return hasil;
  },

  /** Pesanan dan tagihannya tanpa mengunci (untuk pemeriksaan awal sebelum memanggil Midtrans). */
  async baca(pesananId: number): Promise<PesananDanBayar | null> {
    return bacaPesananDanBayar(pool, pesananId, false);
  },

  /** Seperti `baca`, untuk pesanan (berdasarkan kode) milik seorang pembeli; null bila bukan miliknya. */
  async bacaMilikPembeli(kode: string, pembeliId: number): Promise<PesananDanBayar | null> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT id FROM pesanan WHERE kode = ? AND pembeli_id = ?", [kode, pembeliId]);
    return rows[0] ? bacaPesananDanBayar(pool, Number(rows[0].id), false) : null;
  },

  /**
   * Menjalankan `fn` dalam satu transaksi dengan baris pesanan dan pembayarannya dikunci (SELECT ... FOR UPDATE).
   * `fn` menerima keadaan terkini; galat yang dilempar `fn` membatalkan seluruh perubahan.
   * @returns hasil `fn`, atau null bila pesanan tidak ada.
   */
  async dalamKunci<T>(pesananId: number, fn: (conn: PoolConnection, k: PesananDanBayar) => Promise<T>): Promise<T | null> {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const k = await bacaPesananDanBayar(conn, pesananId, true);
      const hasil = k ? await fn(conn, k) : null;
      await conn.commit();
      return hasil;
    } catch (error) {
      await conn.rollback().catch(() => undefined);
      throw error;
    } finally {
      conn.release();
    }
  },

  /**
   * Menyimpan sesi Snap baru sebagai percobaan bayar terkini (jenis bayar dan id transaksi percobaan lama dikosongkan).
   * kedaluwarsa_pada tidak pernah diubah: batas bayar tetap sejak pesanan dibuat, dan pesanan lama tetap tanpa batas (NULL).
   */
  async simpanSesi(conn: Penghubung, pesananId: number, s: { referensi: string; kodeBayar: string; waktu: Date }): Promise<void> {
    await conn.query(
      `UPDATE pembayaran
          SET penyedia = 'midtrans', referensi = ?, kode_bayar = ?, status = 'menunggu', percobaan = percobaan + 1,
              jenis_bayar = NULL, id_transaksi = NULL, disinkron_pada = ?
        WHERE pesanan_id = ?`,
      [s.referensi, s.kodeBayar, s.waktu, pesananId],
    );
  },

  /** Menerapkan hasil Midtrans ke tagihan (di dalam transaksi yang sudah mengunci barisnya). */
  async terapkan(conn: Penghubung, pesananId: number, u: PerubahanBayar): Promise<void> {
    await conn.query(
      `UPDATE pembayaran
          SET status = ?,
              dibayar_pada = COALESCE(dibayar_pada, ?),
              penyedia = IF(? IS NULL, penyedia, 'midtrans'),
              jenis_bayar = COALESCE(?, jenis_bayar),
              id_transaksi = COALESCE(?, id_transaksi),
              perlu_refund = IF(?, 1, perlu_refund),
              referensi = COALESCE(?, referensi),
              disinkron_pada = ?
        WHERE pesanan_id = ?`,
      [u.status, u.dibayarPada, u.dibayarPada, u.jenisBayar, u.idTransaksi, u.perluRefund, u.referensi, u.disinkronPada, pesananId],
    );
  },

  async tandaiPesananLunas(conn: Penghubung, pesananId: number): Promise<void> {
    await conn.query("UPDATE pesanan SET lunas = 1 WHERE id = ?", [pesananId]);
  },

  /**
   * Mengklaim giliran sinkron: disinkron_pada diisi `sekarang` hanya bila kosong atau tidak lebih baru dari `sebelum`,
   * agar permintaan yang bersamaan tidak menanyakan status yang sama ke Midtrans berkali-kali.
   * @returns false bila baru saja disinkronkan (dilewati).
   */
  async klaimSinkron(pesananId: number, sekarang: Date, sebelum: Date): Promise<boolean> {
    const [hasil] = await pool.query<ResultSetHeader>(
      "UPDATE pembayaran SET disinkron_pada = ? WHERE pesanan_id = ? AND (disinkron_pada IS NULL OR disinkron_pada <= ?)",
      [sekarang, pesananId, sebelum],
    );
    return hasil.affectedRows > 0;
  },

  /** Sesi Midtrans yang masih menunggu dan belum disinkronkan sejak `sebelum` (yang belum pernah lebih dulu). */
  async perluSinkron(batas: number, sebelum: Date): Promise<number[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT pesanan_id FROM pembayaran
        WHERE penyedia = 'midtrans' AND status = 'menunggu' AND referensi IS NOT NULL
          AND (disinkron_pada IS NULL OR disinkron_pada < ?)
        ORDER BY disinkron_pada IS NOT NULL, disinkron_pada, pesanan_id
        LIMIT ?`,
      [sebelum, batas],
    );
    return rows.map((r) => Number(r.pesanan_id));
  },

  /**
   * Tagihan Midtrans pesanan yang sudah Dibatalkan (gagal/kedaluwarsa) yang batas bayarnya belum lewat lebih dari
   * `batasBayarSejak` dan belum disinkronkan sejak `sinkronSebelum` (yang belum pernah lebih dulu, lalu yang paling lama).
   * Halaman Snap yang terbuka sebelum pembatalan masih bisa dibayar sampai expiry-nya, dan webhook tidak menjangkau localhost.
   */
  async perluCekSetelahBatal(batas: number, batasBayarSejak: Date, sinkronSebelum: Date): Promise<number[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT b.pesanan_id FROM pembayaran b JOIN pesanan o ON o.id = b.pesanan_id
        WHERE b.penyedia = 'midtrans' AND b.status IN ('gagal', 'kedaluwarsa') AND b.referensi IS NOT NULL
          AND b.kedaluwarsa_pada IS NOT NULL AND b.kedaluwarsa_pada > ?
          AND o.status = 'Dibatalkan'
          AND (b.disinkron_pada IS NULL OR b.disinkron_pada < ?)
        ORDER BY b.disinkron_pada IS NOT NULL, b.disinkron_pada, b.pesanan_id
        LIMIT ?`,
      [batasBayarSejak, sinkronSebelum, batas],
    );
    return rows.map((r) => Number(r.pesanan_id));
  },

  /**
   * Kandidat cek ulang untuk pesanan lama tanpa batas bayar (kedaluwarsa_pada NULL) yang sudah Dibatalkan: tagihan Midtrans
   * gagal/kedaluwarsa yang terakhir disinkronkan antara `sinkronSejak` dan `sinkronSebelum` (yang paling lama lebih dulu),
   * beserta referensinya. disinkron_pada diisi saat sesi Snap dibuat lalu hanya bertambah, jadi `sinkronSejak` cukup
   * sebagai batas bawah kasar; batas sebenarnya (expiry Snap = waktu di order_id + batas menit) disaring pemanggil.
   */
  async perluCekSetelahBatalTanpaBatas(batas: number, sinkronSejak: Date, sinkronSebelum: Date): Promise<{ pesananId: number; referensi: string }[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT b.pesanan_id, b.referensi FROM pembayaran b JOIN pesanan o ON o.id = b.pesanan_id
        WHERE b.penyedia = 'midtrans' AND b.status IN ('gagal', 'kedaluwarsa') AND b.referensi IS NOT NULL
          AND b.kedaluwarsa_pada IS NULL
          AND o.status = 'Dibatalkan'
          AND b.disinkron_pada >= ? AND b.disinkron_pada < ?
        ORDER BY b.disinkron_pada, b.pesanan_id
        LIMIT ?`,
      [sinkronSejak, sinkronSebelum, batas],
    );
    return rows.map((r) => ({ pesananId: Number(r.pesanan_id), referensi: String(r.referensi) }));
  },

  /** Pesanan non-COD yang masih Baru, belum lunas, dan batas bayarnya sudah lewat (yang paling lama lebih dulu). */
  async lewatBatas(batas: number, sekarang: Date): Promise<number[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT b.pesanan_id FROM pembayaran b JOIN pesanan o ON o.id = b.pesanan_id
        WHERE b.kedaluwarsa_pada IS NOT NULL AND b.kedaluwarsa_pada < ? AND b.status IN ('menunggu', 'gagal')
          AND o.status = 'Baru' AND o.metode <> 'COD'
        ORDER BY b.kedaluwarsa_pada, b.pesanan_id
        LIMIT ?`,
      [sekarang, batas],
    );
    return rows.map((r) => Number(r.pesanan_id));
  },

  /**
   * Pesanan untuk order_id Midtrans: percobaan terkini lewat referensi; percobaan lama lewat kode pesanan di depan
   * order_id (`kodeTebakan`); sesi lama memakai kode pesanan itu sendiri sebagai order_id.
   */
  async pesananUntukOrderId(orderId: string, kodeTebakan: string): Promise<number | null> {
    const [ref] = await pool.query<RowDataPacket[]>("SELECT pesanan_id FROM pembayaran WHERE referensi = ? LIMIT 1", [orderId]);
    if (ref[0]) return Number(ref[0].pesanan_id);
    const [rows] = await pool.query<RowDataPacket[]>("SELECT id, kode FROM pesanan WHERE kode IN (?)", [[...new Set([kodeTebakan, orderId])]]);
    const cocok = rows.find((r) => r.kode === kodeTebakan) ?? rows.find((r) => r.kode === orderId);
    return cocok ? Number(cocok.id) : null;
  },

  /** Item pesanan untuk item_details Snap (tanpa kunci: dibaca di luar transaksi, sebelum memanggil Snap). */
  async itemUntukSnap(pesananId: number): Promise<{ produkId: number | null; nama: string; harga: number; qty: number }[]> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT produk_id, nama, harga, qty FROM pesanan_item WHERE pesanan_id = ? ORDER BY id", [pesananId]);
    return rows.map((r) => ({ produkId: r.produk_id === null ? null : Number(r.produk_id), nama: String(r.nama), harga: Number(r.harga), qty: Number(r.qty) }));
  },

  /** Nama, email, dan telepon akun pembeli untuk customer_details Snap (tanpa kunci). */
  async kontakUntukSnap(pembeliId: number): Promise<{ nama: string; email: string | null; telepon: string | null } | null> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT nama, email, telepon FROM users WHERE id = ? LIMIT 1", [pembeliId]);
    const r = rows[0];
    return r ? { nama: String(r.nama ?? ""), email: r.email ?? null, telepon: r.telepon ?? null } : null;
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
