import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { batasBayarMenit, METODE_GOPAY_LAMA } from "../config";
import pool from "../db";
import { bisaDibatalkanPembeli, bisaDiprosesToko, keDtoPembayaranPembeli, keDtoPembayaranToko, type PembayaranDto } from "../services/pembayaranStatus";
import type { PesananDto, PesananItemRow, PesananRow, StatusPesanan } from "../types";
import { PembayaranModel, type PembayaranRow } from "./pembayaranModel";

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
  /** Pembeli boleh membatalkan: status Baru dan belum dibayar */
  bisaDibatalkan: boolean;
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
const isDeadlock = (e: unknown) => (e as { code?: string }).code === "ER_LOCK_DEADLOCK";

function keDtoPesanan(rows: PesananRow[], items: PesananItemRow[], bayar: Map<number, PembayaranRow>): PesananDto[] {
  return rows.map((r) => {
    const b = bayar.get(r.id);
    return {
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
      ongkir: r.ongkir,
      totalBayar: r.total + r.ongkir,
      bisaDiproses: bisaDiprosesToko(r.metode, r.lunas, b?.status),
      pembayaran: b ? keDtoPembayaranToko(b, r.status) : null,
    };
  });
}

/** Model tabel `pesanan` dan `pesanan_item`. Hanya berisi akses database. */
export const PesananModel = {
  async idMilikPembeli(kode: string, pembeliId: number): Promise<number | null> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT id FROM pesanan WHERE kode = ? AND pembeli_id = ?", [kode, pembeliId]);
    return rows[0] ? Number(rows[0].id) : null;
  },

  async idMilikToko(kode: string, tokoId: number): Promise<number | null> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT id FROM pesanan WHERE kode = ? AND toko_id = ?", [kode, tokoId]);
    return rows[0] ? Number(rows[0].id) : null;
  },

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

    let sql = `SELECT id, kode, pembeli, metode, lunas, status, total, ongkir, alamat, alamat_lat, alamat_lng, catatan, dibuat_pada FROM pesanan WHERE ${where.join(" AND ")} ORDER BY dibuat_pada DESC, id DESC`;
    if (opsi.limit) {
      sql += " LIMIT ?";
      params.push(opsi.limit);
    }

    const [rows] = await pool.query<PesananRow[]>(sql, params);
    if (rows.length === 0) return [];

    const ids = rows.map((r) => r.id);
    const [items] = await pool.query<PesananItemRow[]>("SELECT pesanan_id, nama, qty, harga FROM pesanan_item WHERE pesanan_id IN (?) ORDER BY id", [ids]);

    return keDtoPesanan(rows, items, await PembayaranModel.untukPesanan(ids));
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
    // "GoPay Auto-deduct" = nama lama GoPay yang masih tersimpan di pesanan lama
    if (opsi.kategoriBayar === "E-Wallet / Instant") where.push(`metode IN ('QRIS', 'GoPay', '${METODE_GOPAY_LAMA}')`);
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
      `SELECT id, kode, pembeli, metode, lunas, status, total, ongkir, alamat, alamat_lat, alamat_lng, catatan, dibuat_pada
         FROM pesanan WHERE ${kondisi} ORDER BY dibuat_pada DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, opsi.limit, (page - 1) * opsi.limit],
    );

    let items: PesananItemRow[] = [];
    const halamanIds = halamanRows.map((r) => r.id);
    if (halamanRows.length > 0) {
      [items] = await pool.query<PesananItemRow[]>("SELECT pesanan_id, nama, qty, harga FROM pesanan_item WHERE pesanan_id IN (?) ORDER BY id", [halamanIds]);
    }
    const bayar = await PembayaranModel.untukPesanan(halamanIds);

    const jumlahStatus: Record<StatusPesanan, number> = { Baru: 0, Diproses: 0, Selesai: 0, Dibatalkan: 0 };
    for (const baris of counts[0]) jumlahStatus[baris.status as StatusPesanan] = Number(baris.jumlah);

    return {
      data: keDtoPesanan(halamanRows, items, bayar),
      meta: { page, limit: opsi.limit, total, totalPages },
      counts: jumlahStatus,
      tanggalTersedia: tanggalTersedia[0].map((baris) => baris.tanggal as string),
    };
  },

  /**
   * Memajukan status pesanan toko (Baru -> Diproses -> Selesai) secara bersyarat: hanya bila statusnya masih `dari` dan
   * pesanan sudah boleh diproses (COD, atau lunas: pesanan.lunas = 1 dan tagihannya berhasil). Penolakan pesanan
   * (Dibatalkan) lewat batalkanPesanan di services/pembayaran.ts.
   * @returns false bila tidak ada yang diubah (status sudah berubah, atau pembayaran online belum lunas).
   */
  async ubahStatus(kode: string, tokoId: number, dari: StatusPesanan, ke: "Diproses" | "Selesai"): Promise<boolean> {
    const [hasil] = await pool.query<ResultSetHeader>(
      `UPDATE pesanan o SET o.status = ?
        WHERE o.kode = ? AND o.toko_id = ? AND o.status = ?
          AND (o.metode = 'COD' OR (o.lunas = 1 AND NOT EXISTS (SELECT 1 FROM pembayaran b WHERE b.pesanan_id = o.id AND b.status <> 'berhasil')))`,
      [ke, kode, tokoId, dari],
    );
    if (hasil.affectedRows === 0) return false;
    // Pesanan COD dibayar tunai saat tiba: lunas ketika pedagang menandainya selesai
    if (ke === "Selesai") await PembayaranModel.lunasiCod(kode, tokoId);
    return true;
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
        // Dua pesanan bersamaan bisa menghasilkan kode sama; ulangi dengan kode berikutnya. Deadlock dengan pembatalan
        // pesanan lain (yang mengembalikan stok produk yang sama) juga diulang: transaksinya sudah dibatalkan MySQL.
        if ((isDuplikat(error) || isDeadlock(error)) && percobaan < 3) continue;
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

    const sekarang = new Date();
    return rows.map((r) => {
      const b = bayar.get(r.id);
      return {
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
        pembayaran: b ? keDtoPembayaranPembeli(b, { status: r.status, metode: r.metode }, sekarang) : null,
        bisaDibatalkan: bisaDibatalkanPembeli(r.status, r.lunas, b?.status),
      };
    });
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
    // Pesanan non-COD harus dibayar sebelum batas waktu (MIDTRANS_BATAS_BAYAR_MENIT); lewat batas dibatalkan otomatis
    const kedaluwarsaPada = d.metode === "COD" ? null : new Date(Math.floor(Date.now() / 1000) * 1000 + batasBayarMenit() * 60_000);
    await PembayaranModel.buat(conn, { pesananId: pesanan.insertId, metode: d.metode, jumlah: total + d.ongkir, kedaluwarsaPada });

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
 * Membatalkan pesanan yang masih Baru di dalam transaksi pemanggil (baris pesanan dan pembayarannya sudah dikunci):
 * status menjadi Dibatalkan, stok produk dikembalikan, dan tagihan yang belum lunas ditandai `statusBayar`
 * ("gagal" untuk penolakan toko/pembatalan pembeli: hanya yang masih menunggu; "kedaluwarsa" untuk lewat batas bayar:
 * yang menunggu maupun gagal). Pesanan yang statusnya sudah bukan Baru tidak disentuh.
 * @returns false bila tidak ada yang diubah.
 */
export async function batalkanDalamTransaksi(conn: Pick<PoolConnection, "query">, pesanan: { id: number; toko_id: number }, statusBayar: "gagal" | "kedaluwarsa"): Promise<boolean> {
  const [ubah] = await conn.query<ResultSetHeader>("UPDATE pesanan SET status = 'Dibatalkan' WHERE id = ? AND status = 'Baru'", [pesanan.id]);
  if (ubah.affectedRows === 0) return false;
  // Pesanan lama belum mencatat produk_id: cocokkan lewat nama produk di toko yang sama
  await conn.query(
    `UPDATE produk p JOIN pesanan_item i ON (i.produk_id = p.id OR (i.produk_id IS NULL AND p.toko_id = ? AND p.nama = i.nama))
        SET p.stok = p.stok + i.qty
      WHERE i.pesanan_id = ?`,
    [pesanan.toko_id, pesanan.id],
  );
  const statusLama = statusBayar === "kedaluwarsa" ? ["menunggu", "gagal"] : ["menunggu"];
  await conn.query("UPDATE pembayaran SET status = ? WHERE pesanan_id = ? AND status IN (?)", [statusBayar, pesanan.id, statusLama]);
  return true;
}
