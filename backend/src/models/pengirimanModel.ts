import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import pool from "../db";
import type { DriverKurir, PenyediaKurir, RiwayatKurir } from "../types/kurir";
import type { StatusBayar, StatusPesanan } from "../types";

export interface PengirimanRow extends RowDataPacket {
  id: number;
  pesanan_id: number;
  penyedia: PenyediaKurir;
  kurir: string;
  layanan: string;
  id_eksternal: string | null;
  nomor_resi: string | null;
  tracking_id: string | null;
  status: string;
  harga: number;
  driver_nama: string | null;
  driver_telepon: string | null;
  driver_plat: string | null;
  driver_foto: string | null;
  link_lacak: string | null;
  /** Sudah diurai menjadi larik (lihat bersihkanBaris) */
  riwayat: RiwayatKurir[];
  alasan_batal: string | null;
  disinkron_pada: Date | null;
  dibuat_pada: Date;
  diperbarui_pada: Date;
}

/** Data pesanan yang dibutuhkan untuk memanggil kurir: tujuan antar, kontak pembeli, dan identitas lapak. */
export interface KonteksPesananRow extends RowDataPacket {
  id: number;
  kode: string;
  status: StatusPesanan;
  metode: string;
  lunas: number;
  pembeli: string;
  alamat: string | null;
  alamat_lat: string | null;
  alamat_lng: string | null;
  catatan: string | null;
  telepon_pembeli: string | null;
  toko_nama: string;
  toko_lokasi: string;
  telepon_toko: string | null;
  telepon_pedagang: string | null;
  /** Status tagihan di tabel pembayaran; null bila pesanan belum punya baris pembayaran */
  status_bayar: StatusBayar | null;
}

export interface PengirimanBaru {
  pesananId: number;
  penyedia: PenyediaKurir;
  kurir: string;
  layanan: string;
  idEksternal: string | null;
  nomorResi: string | null;
  trackingId: string | null;
  status: string;
  harga: number;
  driver: DriverKurir | null;
  linkLacak: string | null;
  riwayat: RiwayatKurir[];
  /** Waktu pemesanan (juga diperbarui_pada dan disinkron_pada awal) */
  waktu: Date;
}

/** Kolom yang boleh diubah lewat `perbarui` (nama kolom tabel pengiriman). */
export interface PerubahanPengiriman {
  status?: string;
  riwayat?: RiwayatKurir[];
  harga?: number;
  nomor_resi?: string | null;
  tracking_id?: string | null;
  link_lacak?: string | null;
  driver_nama?: string | null;
  driver_telepon?: string | null;
  driver_plat?: string | null;
  driver_foto?: string | null;
  alasan_batal?: string | null;
  disinkron_pada?: Date | null;
}

const KOLOM_UBAH = new Set<string>(["status", "riwayat", "harga", "nomor_resi", "tracking_id", "link_lacak", "driver_nama", "driver_telepon", "driver_plat", "driver_foto", "alasan_batal", "disinkron_pada"]);

const DAFTAR_KOLOM = [
  "id", "pesanan_id", "penyedia", "kurir", "layanan", "id_eksternal", "nomor_resi", "tracking_id", "status", "harga", "driver_nama",
  "driver_telepon", "driver_plat", "driver_foto", "link_lacak", "riwayat", "alasan_batal", "disinkron_pada", "dibuat_pada", "diperbarui_pada",
];
const KOLOM = DAFTAR_KOLOM.join(", ");
const KOLOM_K = DAFTAR_KOLOM.map((k) => `k.${k}`).join(", ");

/** Kolom JSON dikembalikan mysql2 sebagai objek (MySQL) atau teks (MariaDB); keduanya dijadikan larik riwayat. */
function bersihkanBaris(row: PengirimanRow): PengirimanRow {
  let riwayat: unknown = row.riwayat;
  if (typeof riwayat === "string") {
    try {
      riwayat = JSON.parse(riwayat) as unknown;
    } catch {
      riwayat = [];
    }
  }
  row.riwayat = Array.isArray(riwayat)
    ? riwayat.filter((r): r is RiwayatKurir => typeof r?.status === "string" && typeof r?.waktu === "string")
    : [];
  return row;
}

type Penghubung = Pick<PoolConnection, "query">;

/** Model tabel `pengiriman` (pemesanan kurir per pesanan). Hanya berisi akses database. */
export const PengirimanModel = {
  async konteksPesanan(tokoId: number, kode: string): Promise<KonteksPesananRow | null> {
    const [rows] = await pool.query<KonteksPesananRow[]>(
      `SELECT o.id, o.kode, o.status, o.metode, o.lunas, o.pembeli, o.alamat, o.alamat_lat, o.alamat_lng, o.catatan,
              b.telepon AS telepon_pembeli, t.nama AS toko_nama, t.lokasi AS toko_lokasi, t.telepon AS telepon_toko,
              (SELECT u.telepon FROM users u
                WHERE u.toko_id = t.id AND u.role = 'pedagang' AND u.telepon IS NOT NULL AND u.telepon <> ''
                ORDER BY u.id LIMIT 1) AS telepon_pedagang,
              (SELECT bp.status FROM pembayaran bp WHERE bp.pesanan_id = o.id) AS status_bayar
         FROM pesanan o
         JOIN toko t ON t.id = o.toko_id
         LEFT JOIN users b ON b.id = o.pembeli_id
        WHERE o.kode = ? AND o.toko_id = ?`,
      [kode, tokoId],
    );
    return rows[0] ?? null;
  },

  async itemPesanan(pesananId: number): Promise<{ nama: string; qty: number; harga: number }[]> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT nama, qty, harga FROM pesanan_item WHERE pesanan_id = ? ORDER BY id", [pesananId]);
    return rows.map((r) => ({ nama: String(r.nama), qty: Number(r.qty), harga: Number(r.harga) }));
  },

  /** Pengiriman terbaru satu pesanan (aktif atau yang terakhir selesai), null bila belum pernah memanggil kurir. */
  async terbaru(pesananId: number, conn: Penghubung = pool): Promise<PengirimanRow | null> {
    const [rows] = await conn.query<PengirimanRow[]>(`SELECT ${KOLOM} FROM pengiriman WHERE pesanan_id = ? ORDER BY id DESC LIMIT 1`, [pesananId]);
    return rows[0] ? bersihkanBaris(rows[0]) : null;
  },

  /** Pengiriman terbaru pesanan milik seorang pembeli (berdasarkan kode pesanan). */
  async terbaruMilikPembeli(kode: string, pembeliId: number): Promise<PengirimanRow | null> {
    const [rows] = await pool.query<PengirimanRow[]>(
      `SELECT ${KOLOM_K}
         FROM pengiriman k JOIN pesanan o ON o.id = k.pesanan_id
        WHERE o.kode = ? AND o.pembeli_id = ?
        ORDER BY k.id DESC LIMIT 1`,
      [kode, pembeliId],
    );
    return rows[0] ? bersihkanBaris(rows[0]) : null;
  },

  async byId(id: number): Promise<PengirimanRow | null> {
    const [rows] = await pool.query<PengirimanRow[]>(`SELECT ${KOLOM} FROM pengiriman WHERE id = ?`, [id]);
    return rows[0] ? bersihkanBaris(rows[0]) : null;
  },

  async byIdEksternal(idEksternal: string): Promise<PengirimanRow | null> {
    const [rows] = await pool.query<PengirimanRow[]>(`SELECT ${KOLOM} FROM pengiriman WHERE id_eksternal = ?`, [idEksternal]);
    return rows[0] ? bersihkanBaris(rows[0]) : null;
  },

  /**
   * Menjalankan `fn` dalam satu transaksi dengan baris pesanan dikunci (SELECT ... FOR UPDATE), agar dua
   * permintaan panggil kurir untuk pesanan yang sama tidak berjalan bersamaan. `fn` menerima status pesanan terkini.
   */
  async dalamKunciPesanan<T>(pesananId: number, fn: (conn: PoolConnection, statusPesanan: StatusPesanan | null) => Promise<T>): Promise<T> {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query<RowDataPacket[]>("SELECT status FROM pesanan WHERE id = ? FOR UPDATE", [pesananId]);
      const hasil = await fn(conn, rows[0] ? (rows[0].status as StatusPesanan) : null);
      await conn.commit();
      return hasil;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  async buat(conn: Penghubung, d: PengirimanBaru): Promise<number> {
    const [hasil] = await conn.query<ResultSetHeader>(
      `INSERT INTO pengiriman (pesanan_id, penyedia, kurir, layanan, id_eksternal, nomor_resi, tracking_id, status, harga,
                               driver_nama, driver_telepon, driver_plat, driver_foto, link_lacak, riwayat, disinkron_pada, dibuat_pada, diperbarui_pada)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        d.pesananId, d.penyedia, d.kurir, d.layanan, d.idEksternal, d.nomorResi, d.trackingId, d.status, d.harga,
        d.driver?.nama ?? null, d.driver?.telepon ?? null, d.driver?.plat ?? null, d.driver?.foto ?? null, d.linkLacak,
        JSON.stringify(d.riwayat), d.waktu, d.waktu, d.waktu,
      ],
    );
    return hasil.insertId;
  },

  /** Mengisi id eksternal dan nomor resi setelah baris dibuat (pengiriman simulasi memakai "SIM-<id>"). */
  async aturIdEksternal(conn: Penghubung, id: number, idEksternal: string, nomorResi: string | null): Promise<void> {
    await conn.query("UPDATE pengiriman SET id_eksternal = ?, nomor_resi = ? WHERE id = ?", [idEksternal, nomorResi, id]);
  },

  /**
   * Mengubah kolom yang disebut di `ubah`. diperbarui_pada ikut diisi `waktu` kecuali yang berubah hanya disinkron_pada.
   * Dengan `syaratStatus`, baris hanya diubah bila statusnya masih itu (mencegah menimpa perubahan yang lebih baru).
   * @returns true bila ada baris yang diubah.
   */
  async perbarui(id: number, ubah: PerubahanPengiriman, waktu: Date, syaratStatus?: string): Promise<boolean> {
    const kolom = Object.entries(ubah).filter(([k, v]) => KOLOM_UBAH.has(k) && v !== undefined);
    if (kolom.length === 0) return false;
    const set = kolom.map(([k]) => `${k} = ?`);
    const nilai: unknown[] = kolom.map(([k, v]) => (k === "riwayat" ? JSON.stringify(v) : v));
    if (kolom.some(([k]) => k !== "disinkron_pada")) {
      set.push("diperbarui_pada = ?");
      nilai.push(waktu);
    }
    let sql = `UPDATE pengiriman SET ${set.join(", ")} WHERE id = ?`;
    nilai.push(id);
    if (syaratStatus !== undefined) {
      sql += " AND status = ?";
      nilai.push(syaratStatus);
    }
    const [hasil] = await pool.query<ResultSetHeader>(sql, nilai);
    return hasil.affectedRows > 0;
  },
};
