import type { ResultSetHeader, RowDataPacket } from "mysql2";
import pool from "../db";
import type { PesananDto, PesananItemRow, PesananRow, StatusPesanan } from "../types";
import { PembayaranModel, type PembayaranDto } from "./pembayaranModel";

export interface OpsiPesanan {
  kode?: string;
  status?: StatusPesanan;
  limit?: number;
}

export interface OpsiHalamanPesanan {
  page: number;
  limit: number;
  status?: StatusPesanan;
  query?: string;
  kategoriBayar?: "E-Wallet / Instant" | "Transfer Bank (Virtual Account)" | "Tunai (COD)";
  tanggal?: string;
}

export interface HalamanPesanan {
  data: PesananDto[];
  meta: { page: number; limit: number; total: number; totalPages: number };
  counts: Record<StatusPesanan, number>;
  tanggalTersedia: string[];
}

/** Galat yang aman ditampilkan ke pembeli (stok kurang, produk tidak tersedia, dst.). */
export class GalatPesanan extends Error {}

export interface DataPesananBaru {
  pembeliId: number;
  pembeliNama: string;
  items: { produkId: number; qty: number }[];
  metode: string;
  alamat: string;
  catatan: string | null;
  lat: number | null;
  lng: number | null;
  ongkir: number;
}

/** Pesanan menurut sudut pandang pembeli. */
export interface PesananPembeliDto {
  kode: string;
  toko: { id: number; nama: string };
  status: StatusPesanan;
  metode: string;
  lunas: boolean;
  total: number;
  ongkir: number;
  /** total + ongkir: yang harus dibayar pembeli */
  totalBayar: number;
  alamat: string | null;
  alamatLat: number | null;
  alamatLng: number | null;
  catatan: string | null;
  dibuatPada: string;
  items: { nama: string; qty: number; harga: number }[];
  pembayaran: PembayaranDto | null;
}

interface ProdukKunci extends RowDataPacket {
  id: number;
  toko_id: number;
  nama: string;
  harga: number;
  stok: number;
  aktif: number;
}

interface PesananPembeliRow extends RowDataPacket {
  id: number;
  kode: string;
  toko_id: number;
  toko: string;
  metode: string;
  lunas: number;
  status: StatusPesanan;
  total: number;
  ongkir: number;
  alamat: string | null;
  alamat_lat: string | null;
  alamat_lng: string | null;
  catatan: string | null;
  dibuat_pada: Date;
}

const isDuplikat = (e: unknown) => (e as { code?: string }).code === "ER_DUP_ENTRY";

function keDtoPesanan(rows: PesananRow[], items: PesananItemRow[]): PesananDto[] {
  return rows.map((r) => ({
    kode: r.kode,
    pembeli: r.pembeli,
    metode: r.metode,
    lunas: Boolean(r.lunas),
    status: r.status,
    total: r.total,
    alamat: r.alamat,
    alamatLat: r.alamat_lat === null ? null : Number(r.alamat_lat),
    alamatLng: r.alamat_lng === null ? null : Number(r.alamat_lng),
    catatan: r.catatan,
    dibuatPada: r.dibuat_pada.toISOString(),
    items: items.filter((i) => i.pesanan_id === r.id).map((i) => ({ nama: i.nama, qty: i.qty, harga: i.harga })),
  }));
}

/** Model tabel `pesanan` dan `pesanan_item`. Hanya berisi akses database. */
export const PesananModel = {
  /** Pesanan milik toko beserta item-itemnya, terbaru lebih dulu. */
  async cari(tokoId: number, opsi: OpsiPesanan = {}): Promise<PesananDto[]> {
    const where = ["toko_id = ?"];
    const params: (string | number)[] = [tokoId];
    if (opsi.kode) {
      where.push("kode = ?");
      params.push(opsi.kode);
    }
    if (opsi.status) {
      where.push("status = ?");
      params.push(opsi.status);
    }

    let sql = `SELECT id, kode, pembeli, metode, lunas, status, total, alamat, alamat_lat, alamat_lng, catatan, dibuat_pada FROM pesanan WHERE ${where.join(" AND ")} ORDER BY dibuat_pada DESC, id DESC`;
    if (opsi.limit) {
      sql += " LIMIT ?";
      params.push(opsi.limit);
    }

    const [rows] = await pool.query<PesananRow[]>(sql, params);
    if (rows.length === 0) return [];

    const [items] = await pool.query<PesananItemRow[]>("SELECT pesanan_id, nama, qty, harga FROM pesanan_item WHERE pesanan_id IN (?) ORDER BY id", [rows.map((r) => r.id)]);

    return keDtoPesanan(rows, items);
  },

  async halaman(tokoId: number, opsi: OpsiHalamanPesanan): Promise<HalamanPesanan> {
    const where = ["toko_id = ?"];
    const params: (string | number)[] = [tokoId];
    if (opsi.tanggal) {
      where.push("DATE(dibuat_pada) = ?");
      params.push(opsi.tanggal);
    }
    if (opsi.status) {
      where.push("status = ?");
      params.push(opsi.status);
    }
    if (opsi.kategoriBayar === "E-Wallet / Instant") where.push("metode IN ('QRIS', 'GoPay Auto-deduct')");
    if (opsi.kategoriBayar === "Transfer Bank (Virtual Account)") where.push("metode IN ('BCA VA', 'Mandiri VA', 'BRI VA')");
    if (opsi.kategoriBayar === "Tunai (COD)") where.push("metode = 'COD'");
    if (opsi.query) {
      const cari = `%${opsi.query.replace(/[\\%_]/g, "\\$&")}%`;
      where.push("(kode LIKE ? OR CONCAT('#', kode) LIKE ? OR pembeli LIKE ?)");
      params.push(cari, cari, cari);
    }

    const kondisi = where.join(" AND ");
    const tanggalWhere = ["toko_id = ?"];
    const tanggalParams: (string | number)[] = [tokoId];
    if (opsi.tanggal) {
      tanggalWhere.push("DATE(dibuat_pada) = ?");
      tanggalParams.push(opsi.tanggal);
    }

    const [jumlah, counts, tanggalTersedia] = await Promise.all([
      pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM pesanan WHERE ${kondisi}`, params),
      pool.query<RowDataPacket[]>(`SELECT status, COUNT(*) AS jumlah FROM pesanan WHERE ${tanggalWhere.join(" AND ")} GROUP BY status`, tanggalParams),
      pool.query<RowDataPacket[]>("SELECT DISTINCT DATE_FORMAT(dibuat_pada, '%Y-%m-%d') AS tanggal FROM pesanan WHERE toko_id = ? ORDER BY tanggal", [tokoId]),
    ]);

    const total = Number(jumlah[0][0].total);
    const totalPages = Math.max(1, Math.ceil(total / opsi.limit));
    const page = Math.min(opsi.page, totalPages);
    const [halamanRows] = await pool.query<PesananRow[]>(
      `SELECT id, kode, pembeli, metode, lunas, status, total, alamat, alamat_lat, alamat_lng, catatan, dibuat_pada
         FROM pesanan WHERE ${kondisi} ORDER BY dibuat_pada DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, opsi.limit, (page - 1) * opsi.limit],
    );

    let items: PesananItemRow[] = [];
    if (halamanRows.length > 0) {
      [items] = await pool.query<PesananItemRow[]>("SELECT pesanan_id, nama, qty, harga FROM pesanan_item WHERE pesanan_id IN (?) ORDER BY id", [halamanRows.map((r) => r.id)]);
    }

    const jumlahStatus: Record<StatusPesanan, number> = { Baru: 0, Diproses: 0, Selesai: 0, Dibatalkan: 0 };
    for (const baris of counts[0]) jumlahStatus[baris.status as StatusPesanan] = Number(baris.jumlah);

    return {
      data: keDtoPesanan(halamanRows, items),
      meta: { page, limit: opsi.limit, total, totalPages },
      counts: jumlahStatus,
      tanggalTersedia: tanggalTersedia[0].map((baris) => baris.tanggal as string),
    };
  },

  async ubahStatus(kode: string, tokoId: number, status: StatusPesanan): Promise<void> {
    if (status === "Dibatalkan") return batalkan(kode, tokoId);
    await pool.query("UPDATE pesanan SET status = ? WHERE kode = ? AND toko_id = ?", [status, kode, tokoId]);
    // Pesanan COD dibayar tunai saat tiba: lunas ketika pedagang menandainya selesai
    if (status === "Selesai") await PembayaranModel.lunasiCod(kode, tokoId);
  },

  /**
   * Membuat pesanan dari keranjang pembeli dalam satu transaksi: harga dan nama diambil dari database
   * (bukan dari kiriman klien), stok dikunci lalu dikurangi, dan tagihan pembayaran dibuat.
   * @returns kode pesanan. Melempar GalatPesanan bila ada produk yang tidak bisa dipesan.
   */
  async buat(d: DataPesananBaru): Promise<string> {
    for (let percobaan = 0; ; percobaan++) {
      try {
        return await buatSekali(d);
      } catch (error) {
        // Dua pesanan bersamaan bisa menghasilkan kode sama; ulangi dengan kode berikutnya
        if (isDuplikat(error) && percobaan < 3) continue;
        throw error;
      }
    }
  },

  /** Jumlah pesanan yang dibuat pembeli dalam N menit terakhir (pembatas penyalahgunaan). */
  async jumlahTerakhir(pembeliId: number, menit: number): Promise<number> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM pesanan WHERE pembeli_id = ? AND dibuat_pada > (NOW() - INTERVAL ? MINUTE)", [pembeliId, menit]);
    return Number(rows[0].n);
  },

  /** Jumlah seluruh pesanan seorang pembeli (untuk pagination riwayat). */
  async jumlahMilikPembeli(pembeliId: number): Promise<number> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM pesanan WHERE pembeli_id = ?", [pembeliId]);
    return Number(rows[0].n);
  },

  /** Pesanan milik seorang pembeli (opsional satu kode), terbaru lebih dulu; tanpa `halaman` maksimal 50 pertama. */
  async milikPembeli(pembeliId: number, kode?: string, halaman?: { limit: number; offset: number }): Promise<PesananPembeliDto[]> {
    const params: (string | number)[] = [pembeliId];
    if (kode) params.push(kode);
    params.push(halaman?.limit ?? 50, halaman?.offset ?? 0);
    const [rows] = await pool.query<PesananPembeliRow[]>(
      `SELECT o.id, o.kode, o.toko_id, t.nama AS toko, o.metode, o.lunas, o.status, o.total, o.ongkir, o.alamat, o.alamat_lat, o.alamat_lng, o.catatan, o.dibuat_pada
         FROM pesanan o JOIN toko t ON t.id = o.toko_id
        WHERE o.pembeli_id = ? ${kode ? "AND o.kode = ?" : ""}
        ORDER BY o.dibuat_pada DESC, o.id DESC LIMIT ? OFFSET ?`,
      params,
    );
    if (rows.length === 0) return [];

    const ids = rows.map((r) => r.id);
    const [items] = await pool.query<PesananItemRow[]>("SELECT pesanan_id, nama, qty, harga FROM pesanan_item WHERE pesanan_id IN (?) ORDER BY id", [ids]);
    const bayar = await PembayaranModel.untukPesanan(ids);

    return rows.map((r) => ({
      kode: r.kode,
      toko: { id: r.toko_id, nama: r.toko },
      status: r.status,
      metode: r.metode,
      lunas: Boolean(r.lunas),
      total: r.total,
      ongkir: r.ongkir,
      totalBayar: r.total + r.ongkir,
      alamat: r.alamat,
      alamatLat: r.alamat_lat === null ? null : Number(r.alamat_lat),
      alamatLng: r.alamat_lng === null ? null : Number(r.alamat_lng),
      catatan: r.catatan,
      dibuatPada: r.dibuat_pada.toISOString(),
      items: items.filter((i) => i.pesanan_id === r.id).map((i) => ({ nama: i.nama, qty: i.qty, harga: i.harga })),
      pembayaran: bayar.get(r.id) ?? null,
    }));
  },
};

async function buatSekali(d: DataPesananBaru): Promise<string> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Kunci baris produk selama transaksi agar dua pembeli tidak membeli stok terakhir bersamaan
    const ids = d.items.map((i) => i.produkId);
    const [produk] = await conn.query<ProdukKunci[]>("SELECT id, toko_id, nama, harga, stok, aktif FROM produk WHERE id IN (?) FOR UPDATE", [ids]);
    const peta = new Map(produk.map((p) => [p.id, p]));

    for (const it of d.items) {
      const p = peta.get(it.produkId);
      if (!p) throw new GalatPesanan("Ada produk di keranjang yang sudah tidak tersedia.");
      if (!p.aktif) throw new GalatPesanan(`${p.nama} sedang tidak dijual.`);
      if (p.stok < it.qty) throw new GalatPesanan(p.stok === 0 ? `${p.nama} sudah habis.` : `Stok ${p.nama} tinggal ${p.stok}.`);
    }

    const tokoIds = new Set(produk.map((p) => p.toko_id));
    if (tokoIds.size !== 1) throw new GalatPesanan("Satu pesanan hanya untuk satu warung. Pesan dari warung lain secara terpisah.");
    const tokoId = produk[0].toko_id;

    // Hanya toko yang akun pedagangnya sudah diverifikasi yang boleh menerima pesanan
    const [toko] = await conn.query<RowDataPacket[]>(
      "SELECT t.id FROM toko t WHERE t.id = ? AND EXISTS (SELECT 1 FROM users u WHERE u.toko_id = t.id AND u.role = 'pedagang' AND u.status = 'aktif')",
      [tokoId],
    );
    if (toko.length === 0) throw new GalatPesanan("Warung ini sedang tidak menerima pesanan.");

    const total = d.items.reduce((s, it) => s + peta.get(it.produkId)!.harga * it.qty, 0);

    const [[urut]] = await conn.query<RowDataPacket[]>("SELECT COALESCE(MAX(CAST(SUBSTRING(kode, 5) AS UNSIGNED)), 1000) + 1 AS n FROM pesanan WHERE kode REGEXP '^ORD-[0-9]+$' FOR UPDATE");
    const kode = `ORD-${urut.n}`;

    const [pesanan] = await conn.query<ResultSetHeader>(
      "INSERT INTO pesanan (kode, toko_id, pembeli, pembeli_id, metode, lunas, status, total, ongkir, alamat, alamat_lat, alamat_lng, catatan) VALUES (?, ?, ?, ?, ?, 0, 'Baru', ?, ?, ?, ?, ?, ?)",
      [kode, tokoId, d.pembeliNama, d.pembeliId, d.metode, total, d.ongkir, d.alamat, d.lat, d.lng, d.catatan],
    );
    for (const it of d.items) {
      const p = peta.get(it.produkId)!;
      await conn.query("INSERT INTO pesanan_item (pesanan_id, produk_id, nama, qty, harga) VALUES (?, ?, ?, ?, ?)", [pesanan.insertId, p.id, p.nama, it.qty, p.harga]);
      await conn.query("UPDATE produk SET stok = stok - ? WHERE id = ?", [it.qty, p.id]);
    }
    await PembayaranModel.buat(conn, { pesananId: pesanan.insertId, metode: d.metode, jumlah: total + d.ongkir });

    await conn.commit();
    return kode;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

/**
 * Menolak pesanan yang masih Baru: status menjadi Dibatalkan, stok produk dikembalikan, dan tagihan ditandai gagal.
 * Satu transaksi; pesanan yang statusnya sudah berubah (mis. sudah diterima) tidak disentuh.
 */
async function batalkan(kode: string, tokoId: number): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [ubah] = await conn.query<ResultSetHeader>("UPDATE pesanan SET status = 'Dibatalkan' WHERE kode = ? AND toko_id = ? AND status = 'Baru'", [kode, tokoId]);
    if (ubah.affectedRows > 0) {
      const [[o]] = await conn.query<RowDataPacket[]>("SELECT id FROM pesanan WHERE kode = ? AND toko_id = ?", [kode, tokoId]);
      // Pesanan lama belum mencatat produk_id: cocokkan lewat nama produk di toko yang sama
      await conn.query(
        `UPDATE produk p JOIN pesanan_item i ON (i.produk_id = p.id OR (i.produk_id IS NULL AND p.toko_id = ? AND p.nama = i.nama))
            SET p.stok = p.stok + i.qty
          WHERE i.pesanan_id = ?`,
        [tokoId, o.id],
      );
      await conn.query("UPDATE pembayaran SET status = 'gagal' WHERE pesanan_id = ? AND status = 'menunggu'", [o.id]);
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}
