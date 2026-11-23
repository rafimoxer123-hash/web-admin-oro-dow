import type { ResultSetHeader, RowDataPacket } from "mysql2";
import pool from "../db";
import type { UserRow } from "../types";
import { hitungHalaman, likeAman, metaDari, type MetaHalaman } from "../utils/halaman";

export type StatusAkun = "menunggu" | "aktif" | "ditangguhkan";
export const STATUS_AKUN: readonly StatusAkun[] = ["menunggu", "aktif", "ditangguhkan"];
export type PeranAkun = "pedagang" | "admin" | "superadmin" | "pembeli";

/** Baris daftar pedagang terdaftar (gabungan users + toko) untuk halaman pengelola. */
export interface PedagangRow extends RowDataPacket {
  id: number;
  toko: string;
  pemilik: string;
  lapak: string;
  telepon: string | null;
  email: string | null;
  status: StatusAkun;
  dibuat_pada: Date;
  produk: number;
  pesanan: number;
}

/** Baris daftar akun untuk super admin. */
export interface PenggunaRow extends RowDataPacket {
  id: number;
  nama: string;
  email: string | null;
  role: PeranAkun;
  status: StatusAkun;
  toko_id: number | null;
  toko: string | null;
  telepon: string | null;
  dibuat_pada: Date | null;
}

export interface AuthInfo extends RowDataPacket {
  role: PeranAkun;
  status: StatusAkun;
  toko_id: number | null;
  auth_version: number;
}

export interface DataPendaftaran {
  toko: string;
  pemilik: string;
  lapak: string;
  email: string;
  telepon: string;
  passwordHash: string;
}

/** Model tabel `users` (akun pedagang dan pengelola). Hanya berisi akses database. */
export const UserModel = {
  async cariByEmail(email: string): Promise<UserRow | undefined> {
    const [rows] = await pool.query<UserRow[]>("SELECT id, nama, email, password_hash, role, status, toko_id, auth_version, google_sub FROM users WHERE email = ? LIMIT 1", [email]);
    return rows[0];
  },

  async cariByGoogleSub(sub: string): Promise<UserRow | undefined> {
    const [rows] = await pool.query<UserRow[]>("SELECT id, nama, email, password_hash, role, status, toko_id, auth_version, google_sub FROM users WHERE google_sub = ? LIMIT 1", [sub]);
    return rows[0];
  },

  /** Membuat akun pembeli dari akun Google: langsung aktif (email sudah diverifikasi Google), tanpa kata sandi dan telepon. */
  async buatPembeliGoogle(d: { nama: string; email: string; googleSub: string }): Promise<number> {
    const [hasil] = await pool.query<ResultSetHeader>("INSERT INTO users (nama, email, password_hash, role, status, toko_id, google_sub) VALUES (?, ?, NULL, 'pembeli', 'aktif', NULL, ?)", [d.nama, d.email, d.googleSub]);
    return hasil.insertId;
  },

  /** Menautkan akun Google ke akun pembeli yang sudah ada dan memastikannya aktif. */
  async tautkanGoogle(id: number, googleSub: string): Promise<void> {
    await pool.query("UPDATE users SET google_sub = ?, status = IF(status = 'menunggu', 'aktif', status) WHERE id = ? AND role = 'pembeli'", [googleSub, id]);
  },

  /** Hak akses dan versi sesi terkini untuk memvalidasi setiap token. */
  async authInfoById(id: number): Promise<AuthInfo | undefined> {
    const [rows] = await pool.query<AuthInfo[]>("SELECT role, status, toko_id, auth_version FROM users WHERE id = ? LIMIT 1", [id]);
    return rows[0];
  },

  /** Mencabut semua token yang sudah diterbitkan untuk akun. */
  async revokeSessions(id: number): Promise<void> {
    await pool.query("UPDATE users SET auth_version = auth_version + 1 WHERE id = ?", [id]);
  },

  /** Semua akun beserta nama toko (bagi pedagang) untuk halaman pengguna super admin. */
  async semuaPengguna(): Promise<PenggunaRow[]> {
    const [rows] = await pool.query<PenggunaRow[]>(
      `SELECT u.id, u.nama, u.email, u.role, u.status, u.toko_id, t.nama AS toko, COALESCE(u.telepon, t.telepon) AS telepon, u.dibuat_pada
         FROM users u LEFT JOIN toko t ON t.id = u.toko_id
        ORDER BY u.dibuat_pada DESC, u.id DESC`,
    );
    return rows;
  },

  /** Satu halaman akun untuk super admin, dengan pencarian (nama, email, toko, telepon) dan filter peran/status. */
  async halamanPengguna(o: { page: number; limit: number; q?: string; role?: PeranAkun; status?: StatusAkun }): Promise<{ rows: PenggunaRow[]; meta: MetaHalaman }> {
    const where = ["1 = 1"];
    const params: (string | number)[] = [];
    if (o.role) (where.push("u.role = ?"), params.push(o.role));
    if (o.status) (where.push("u.status = ?"), params.push(o.status));
    if (o.q) {
      const k = likeAman(o.q);
      where.push("(u.nama LIKE ? OR u.email LIKE ? OR t.nama LIKE ? OR COALESCE(u.telepon, t.telepon) LIKE ?)");
      params.push(k, k, k, k);
    }
    const kondisi = where.join(" AND ");
    const [hit] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM users u LEFT JOIN toko t ON t.id = u.toko_id WHERE ${kondisi}`, params);
    const h = hitungHalaman(Number(hit[0].total), o.page, o.limit);
    const [rows] = await pool.query<PenggunaRow[]>(
      `SELECT u.id, u.nama, u.email, u.role, u.status, u.toko_id, t.nama AS toko, COALESCE(u.telepon, t.telepon) AS telepon, u.dibuat_pada
         FROM users u LEFT JOIN toko t ON t.id = u.toko_id
        WHERE ${kondisi}
        ORDER BY u.dibuat_pada DESC, u.id DESC LIMIT ? OFFSET ?`,
      [...params, h.limit, h.offset],
    );
    return { rows, meta: metaDari(h) };
  },

  /** Hitungan seluruh akun (bukan hanya halaman ini) untuk kartu ringkasan. */
  async ringkasanPengguna(): Promise<{ total: number; pembeli: number; pedagang: number; staf: number; menunggu: number }> {
    const [r] = await pool.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS total, SUM(role = 'pembeli') AS pembeli, SUM(role = 'pedagang') AS pedagang, SUM(role IN ('admin', 'superadmin')) AS staf, SUM(status = 'menunggu') AS menunggu FROM users",
    );
    return { total: Number(r[0].total), pembeli: Number(r[0].pembeli ?? 0), pedagang: Number(r[0].pedagang ?? 0), staf: Number(r[0].staf ?? 0), menunggu: Number(r[0].menunggu ?? 0) };
  },

  /** Mengubah status akun (selain super admin). @returns true bila ada yang berubah */
  async ubahStatusAkun(id: number, status: StatusAkun): Promise<boolean> {
    const [hasil] = await pool.query<ResultSetHeader>("UPDATE users SET status = ?, auth_version = auth_version + 1 WHERE id = ? AND role <> 'superadmin'", [status, id]);
    return hasil.affectedRows > 0;
  },

  /** Mengubah status akun pedagang pemilik sebuah toko. @returns true bila ada yang berubah */
  async ubahStatusByToko(tokoId: number, status: StatusAkun): Promise<boolean> {
    const [hasil] = await pool.query<ResultSetHeader>("UPDATE users SET status = ?, auth_version = auth_version + 1 WHERE toko_id = ? AND role = 'pedagang'", [status, tokoId]);
    return hasil.affectedRows > 0;
  },

  async semuaRingkas(): Promise<RowDataPacket[]> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT id, nama, role FROM users");
    return rows;
  },

  /** Membuat toko dan akun pedagang (status "menunggu") dalam satu transaksi. Melempar ER_DUP_ENTRY bila email sudah ada. */
  async buatPedagang(d: DataPendaftaran): Promise<void> {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [toko] = await conn.query<ResultSetHeader>("INSERT INTO toko (nama, pemilik, lokasi, telepon) VALUES (?, ?, ?, ?)", [d.toko, d.pemilik, d.lapak, d.telepon]);
      // Status "menunggu": akun baru aktif setelah diverifikasi pengelola pasar
      await conn.query("INSERT INTO users (nama, email, password_hash, role, status, toko_id) VALUES (?, ?, ?, 'pedagang', 'menunggu', ?)", [d.pemilik, d.email, d.passwordHash, toko.insertId]);
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  /** Membuat akun pembeli berstatus "menunggu" sampai emailnya diverifikasi dengan kode. Melempar ER_DUP_ENTRY bila email sudah ada. */
  async buatPembeli(d: { nama: string; email: string; telepon: string; passwordHash: string }): Promise<number> {
    const [hasil] = await pool.query<ResultSetHeader>("INSERT INTO users (nama, email, telepon, password_hash, role, status, toko_id) VALUES (?, ?, ?, ?, 'pembeli', 'menunggu', NULL)", [d.nama, d.email, d.telepon, d.passwordHash]);
    return hasil.insertId;
  },

  /** Pendaftar yang salah mengetik data dan mendaftar lagi sebelum verifikasi: datanya diganti, akun tetap menunggu. */
  async perbaruiPembeliBelumVerifikasi(id: number, d: { nama: string; telepon: string; passwordHash: string }): Promise<void> {
    await pool.query("UPDATE users SET nama = ?, telepon = ?, password_hash = ? WHERE id = ? AND role = 'pembeli' AND status = 'menunggu'", [d.nama, d.telepon, d.passwordHash, id]);
  },

  /** Mengganti kata sandi akun pembeli yang aktif. @returns true bila ada yang berubah */
  async ubahPasswordPembeli(id: number, passwordHash: string): Promise<boolean> {
    const [hasil] = await pool.query<ResultSetHeader>("UPDATE users SET password_hash = ?, auth_version = auth_version + 1 WHERE id = ? AND role = 'pembeli' AND status = 'aktif'", [passwordHash, id]);
    return hasil.affectedRows > 0;
  },

  /** Mengaktifkan akun pembeli setelah kode email benar. @returns true bila ada yang berubah */
  async aktifkanPembeli(id: number): Promise<boolean> {
    const [hasil] = await pool.query<ResultSetHeader>("UPDATE users SET status = 'aktif' WHERE id = ? AND role = 'pembeli' AND status = 'menunggu'", [id]);
    return hasil.affectedRows > 0;
  },

  /** Profil pembeli untuk aplikasi mobile. */
  async profilPembeli(id: number): Promise<{ id: number; nama: string; email: string; telepon: string | null } | undefined> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT id, nama, email, telepon FROM users WHERE id = ? AND role = 'pembeli' LIMIT 1", [id]);
    return rows[0] as { id: number; nama: string; email: string; telepon: string | null } | undefined;
  },

  /** Semua pedagang beserta tokonya; yang menunggu verifikasi ditaruh paling atas. */
  async daftarPedagang(): Promise<PedagangRow[]> {
    const [rows] = await pool.query<PedagangRow[]>(
      `SELECT u.id, t.nama AS toko, t.pemilik, t.lokasi AS lapak, t.telepon, u.email, u.status, t.dibuat_pada,
              (SELECT COUNT(*) FROM produk p WHERE p.toko_id = t.id) AS produk,
              (SELECT COUNT(*) FROM pesanan o WHERE o.toko_id = t.id) AS pesanan
         FROM users u JOIN toko t ON t.id = u.toko_id
        WHERE u.role = 'pedagang'
        ORDER BY (u.status = 'menunggu') DESC, t.dibuat_pada DESC`,
    );
    return rows;
  },

  /** Satu halaman pedagang; yang menunggu verifikasi tetap paling atas. Pencarian: toko, pemilik, email, lapak. */
  async halamanPedagang(o: { page: number; limit: number; q?: string; status?: "aktif" | "menunggu" }): Promise<{ rows: PedagangRow[]; meta: MetaHalaman }> {
    const where = ["u.role = 'pedagang'"];
    const params: (string | number)[] = [];
    if (o.status) (where.push("u.status = ?"), params.push(o.status));
    if (o.q) {
      const k = likeAman(o.q);
      where.push("(t.nama LIKE ? OR t.pemilik LIKE ? OR u.email LIKE ? OR t.lokasi LIKE ?)");
      params.push(k, k, k, k);
    }
    const kondisi = where.join(" AND ");
    const [hit] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM users u JOIN toko t ON t.id = u.toko_id WHERE ${kondisi}`, params);
    const h = hitungHalaman(Number(hit[0].total), o.page, o.limit);
    const [rows] = await pool.query<PedagangRow[]>(
      `SELECT u.id, t.nama AS toko, t.pemilik, t.lokasi AS lapak, t.telepon, u.email, u.status, t.dibuat_pada,
              (SELECT COUNT(*) FROM produk p WHERE p.toko_id = t.id) AS produk,
              (SELECT COUNT(*) FROM pesanan o WHERE o.toko_id = t.id) AS pesanan
         FROM users u JOIN toko t ON t.id = u.toko_id
        WHERE ${kondisi}
        ORDER BY (u.status = 'menunggu') DESC, t.dibuat_pada DESC, u.id DESC LIMIT ? OFFSET ?`,
      [...params, h.limit, h.offset],
    );
    return { rows, meta: metaDari(h) };
  },

  async ringkasanPedagang(): Promise<{ total: number; menunggu: number; aktif: number }> {
    const [r] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS total, SUM(status = 'menunggu') AS menunggu, SUM(status = 'aktif') AS aktif FROM users WHERE role = 'pedagang' AND toko_id IS NOT NULL");
    return { total: Number(r[0].total), menunggu: Number(r[0].menunggu ?? 0), aktif: Number(r[0].aktif ?? 0) };
  },

  /** @returns true bila ada akun pedagang yang berubah */
  async ubahStatusPedagang(id: number, status: StatusAkun): Promise<boolean> {
    const [hasil] = await pool.query<ResultSetHeader>("UPDATE users SET status = ?, auth_version = auth_version + 1 WHERE id = ? AND role = 'pedagang'", [status, id]);
    return hasil.affectedRows > 0;
  },
};
