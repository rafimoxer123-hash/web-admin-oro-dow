import "dotenv/config";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";
import mysql, { type RowDataPacket } from "mysql2/promise";

// Membuat tabel (sql/schema.sql), melengkapi kolom users, dan mengisi data contoh.
// Jalankan: npm run db:setup  (MySQL harus sudah menyala)

const DEMO_EMAIL = "legenda@pasaroroorodowo.id";
const DEMO_PASSWORD = "password1234";
// Satu-satunya akun staf: super admin (melihat dan mengelola seluruh toko, akun pedagang, harga acuan, dan log audit).
// Tidak ada pembuatan akun staf lain. Ganti kata sandi sebelum deploy.
const SUPER_EMAIL = "superadmin@pasaroroorodowo.id";
const SUPER_PASSWORD = "SuperAdmin#2026";

type Produk = [nama: string, kategori: string, harga: number, stok: number, aktif: boolean, foto: string];
const produk: Produk[] = [
  ["Rawon daging", "Makanan utama", 30000, 24, true, "/images/rawon-daging.png"],
  ["Nasi pecel Malang", "Makanan utama", 25000, 18, true, "/images/nasi-pecel.png"],
  ["Soto ayam kampung", "Makanan utama", 25000, 20, true, "/images/soto-ayam.png"],
  ["Tempe mendol", "Lauk & pendamping", 15000, 8, true, "/images/tempe-mendol.png"],
  ["Es teh manis", "Minuman", 15000, 35, true, "/images/es-teh.png"],
  ["Bakso Malang", "Makanan utama", 25000, 0, false, "/images/bakso-malang.png"],
  ["Lemper ayam", "Jajanan pasar", 8000, 6, true, "/images/lemper-ayam.png"],
  ["Kue lumpur kentang", "Jajanan pasar", 6000, 12, true, "/images/kue-lumpur.png"],
];

type Faq = [kategori: string, pertanyaan: string, jawaban: string];
const faq: Faq[] = [
  [
    "Lokasi lapak",
    "Bagaimana cara memperbarui lokasi lapak saya?",
    "Hubungi pengelola untuk mengonfirmasi perubahan blok atau nomor lapak. Sertakan nama toko, lokasi saat ini, dan lokasi yang ingin diperbarui agar informasi dapat diperiksa."
  ],
  [
    "Perawatan pasar",
    "Di mana saya bisa melihat jadwal perawatan pasar?",
    "Konfirmasikan jadwal terbaru kepada kantor pengelola. Tanyakan tanggal, area yang terdampak, dan kemungkinan perubahan akses agar Anda dapat menyiapkan kegiatan."
  ],
  [
    "Fasilitas pasar",
    "Bagaimana melaporkan fasilitas yang perlu diperbaiki?",
    "Sampaikan nama fasilitas, lokasi kerusakan, dan foto pendukung kepada pengelola melalui email atau datang langsung pada jam layanan."
  ],
  [
    "Akun",
    "Kenapa akun saya belum bisa masuk setelah mendaftar?",
    "Akun pedagang baru berstatus menunggu verifikasi. Pengelola pasar memeriksa data pendaftaran lalu mengaktifkan akun. Setelah aktif, Anda bisa masuk dengan email dan kata sandi yang didaftarkan. Hubungi pengelola bila verifikasi belum selesai."
  ],
  [
    "Akun",
    "Bagaimana syarat kata sandi yang valid?",
    "Kata sandi minimal 8 karakter dan memuat huruf, angka, serta satu karakter khusus seperti ! @ atau #."
  ],
  [
    "Pesanan",
    "Bagaimana cara memproses pesanan masuk?",
    "Buka menu Pesanan. Pesanan baru berstatus Baru. Tekan tombol aksi untuk mengubahnya menjadi Diproses saat Anda mulai menyiapkan, lalu Selesai setelah pesanan diterima pembeli. Status tidak bisa dimundurkan."
  ],
  [
    "Pesanan",
    "Bagaimana melihat pesanan pada tanggal tertentu?",
    "Di halaman Pesanan, klik tombol tanggal lalu pilih tanggal di kalender. Tanggal yang memiliki pesanan diberi titik. Pilih Semua tanggal untuk melihat seluruh pesanan."
  ],
  [
    "Menu dan produk",
    "Bagaimana menambah produk baru ke etalase?",
    "Buka Kelola Menu lalu tekan Tambah produk. Isi nama, kategori, harga, dan stok, kemudian simpan. Produk baru langsung aktif dan tampil di etalase pembeli."
  ],
  [
    "Menu dan produk",
    "Bagaimana menyembunyikan produk yang sedang habis?",
    "Di Kelola Menu, matikan saklar ketersediaan pada kartu produk. Produk nonaktif tidak tampil kepada pembeli. Anda bisa memfilter daftar dengan pilihan Ketersediaan: Aktif, Nonaktif, atau Stok habis."
  ],
  [
    "Laporan keuangan",
    "Bagaimana pendapatan di Laporan Keuangan dihitung?",
    "Pendapatan dihitung dari pesanan yang berstatus Selesai pada bulan laporan. Pengeluaran berasal dari catatan pengeluaran toko. Laba bersih adalah pendapatan dikurangi pengeluaran, dan margin adalah laba dibagi pendapatan."
  ],
  [
    "Pembayaran",
    "Metode pembayaran apa saja yang didukung?",
    "Pembeli dapat membayar dengan E-Wallet atau instant seperti QRIS dan GoPay, transfer bank melalui Virtual Account BCA, BRI, dan Mandiri, atau tunai saat pesanan diantar (COD). Pengaturannya ada di Profil Toko."
  ]
];

// Perkiraan harga pasar tradisional (Rp per porsi); mudah diubah langsung di tabel harga_acuan
const hargaAcuan: [kataKunci: string, min: number, maks: number][] = [["rawon",15000,40000],["soto",10000,30000],["nasi pecel",8000,25000],["nasi goreng",10000,30000],["mie ayam",8000,25000],["bakso",10000,30000],["nasi campur",10000,30000],["nasi rames",8000,25000],["rujak cingur",10000,25000],["tempe mendol",2000,15000],["tahu",1000,10000],["perkedel",1000,8000],["ayam goreng",8000,30000],["telur",2000,10000],["es teh",3000,15000],["es jeruk",4000,15000],["es campur",8000,20000],["es kelapa",6000,20000],["es dawet",4000,15000],["kopi",3000,25000],["jus",8000,25000],["wedang",3000,15000],["air mineral",3000,8000],["lemper",2000,10000],["kue lumpur",1000,8000],["klepon",1000,8000],["onde onde",1000,8000],["pisang goreng",1000,10000],["lumpia",2000,10000],["arem arem",1500,8000],["cenil",2000,10000],["serabi",2000,12000],["putu",2000,10000],["dimsum",5000,25000]];

/** Satu pernyataan "CREATE TABLE IF NOT EXISTS <tabel> (...);" dari schema.sql, agar definisi tabel hanya ditulis di satu tempat. */
function ddlDariSkema(skema: string, tabel: string): string {
  const cocok = skema.match(new RegExp(`CREATE TABLE IF NOT EXISTS ${tabel} \\([\\s\\S]*?\\r?\\n\\);`));
  if (!cocok) throw new Error(`Definisi tabel ${tabel} tidak ditemukan di sql/schema.sql`);
  return cocok[0];
}

async function tambahKolomJikaBelum(conn: mysql.Connection, tabel: string, kolom: string, definisi: string) {
  const [rows] = await conn.query<RowDataPacket[]>(`SHOW COLUMNS FROM \`${tabel}\` LIKE ?`, [kolom]);
  if (rows.length === 0) {
    await conn.query(`ALTER TABLE \`${tabel}\` ADD COLUMN \`${kolom}\` ${definisi}`);
    console.log(`  + kolom ${tabel}.${kolom}`);
  }
}

async function main() {
  const dbName = process.env.DB_NAME;
  if (!dbName) throw new Error("DB_NAME belum diatur di backend/.env");

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    multipleStatements: true,
  });

  console.log(`Memastikan database ${dbName} ada…`);
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName.replace(/`/g, "")}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await conn.changeUser({ database: dbName });

  console.log("Membuat tabel…");
  const skema = fs.readFileSync(path.join(__dirname, "../../sql/schema.sql"), "utf8");
  await conn.query(skema);

  // Tabel kurir on-demand (GoSend/GrabExpress lewat Biteship) sudah ikut dibuat schema.sql di atas; dipastikan lagi
  // secara eksplisit (CREATE TABLE IF NOT EXISTS, aman diulang) dengan definisi yang sama dari schema.sql.
  console.log("Memastikan tabel pengiriman (kurir)…");
  await conn.query(ddlDariSkema(skema, "pengiriman"));

  console.log("Melengkapi kolom users…");
  await tambahKolomJikaBelum(conn, "users", "email", "VARCHAR(150) NULL UNIQUE");
  await tambahKolomJikaBelum(conn, "users", "password_hash", "VARCHAR(255) NULL");
  await tambahKolomJikaBelum(conn, "users", "auth_version", "INT NOT NULL DEFAULT 0");
  await tambahKolomJikaBelum(conn, "users", "status", "ENUM('menunggu','aktif') NOT NULL DEFAULT 'aktif'");
  await tambahKolomJikaBelum(conn, "users", "toko_id", "INT NULL");
  await tambahKolomJikaBelum(conn, "toko", "foto", "VARCHAR(255) NULL");
  // Akun pembeli (aplikasi mobile) dan data checkout pada pesanan
  // Pesanan boleh ditolak pedagang (status Dibatalkan); item mencatat produknya agar stok bisa dikembalikan
  await conn.query("ALTER TABLE pesanan MODIFY status ENUM('Baru','Diproses','Selesai','Dibatalkan') NOT NULL DEFAULT 'Baru'");
  await tambahKolomJikaBelum(conn, "pesanan_item", "produk_id", "INT NULL");
  // Titik koordinat alamat antar pada pesanan (opsional), agar pedagang bisa membuka lokasi tepat di Google Maps
  await tambahKolomJikaBelum(conn, "pesanan", "alamat_lat", "DECIMAL(9,6) NULL");
  await tambahKolomJikaBelum(conn, "pesanan", "alamat_lng", "DECIMAL(9,6) NULL");
  // Identitas toko yang tampil bagi pembeli
  await tambahKolomJikaBelum(conn, "toko", "deskripsi", "VARCHAR(300) NULL");
  await tambahKolomJikaBelum(conn, "toko", "jam_buka", "CHAR(5) NOT NULL DEFAULT '06:00'");
  await tambahKolomJikaBelum(conn, "toko", "jam_tutup", "CHAR(5) NOT NULL DEFAULT '15:00'");
  await tambahKolomJikaBelum(conn, "users", "telepon", "VARCHAR(30) NULL");
  // Akun yang masuk lewat Google: identitas Google (sub) yang unik; kata sandi boleh kosong
  await tambahKolomJikaBelum(conn, "users", "google_sub", "VARCHAR(40) NULL UNIQUE");
  // Tanggal akun dibuat (untuk daftar pengguna). Akun pedagang memakai tanggal toko yang didaftarkannya.
  await tambahKolomJikaBelum(conn, "users", "dibuat_pada", "DATETIME NULL DEFAULT CURRENT_TIMESTAMP");
  await conn.query("UPDATE users u JOIN toko t ON t.id = u.toko_id SET u.dibuat_pada = t.dibuat_pada WHERE u.role = 'pedagang'");
  await tambahKolomJikaBelum(conn, "pesanan", "pembeli_id", "INT NULL");
  await tambahKolomJikaBelum(conn, "pesanan", "ongkir", "INT NOT NULL DEFAULT 0");
  await tambahKolomJikaBelum(conn, "pesanan", "alamat", "VARCHAR(200) NULL");
  await tambahKolomJikaBelum(conn, "pesanan", "catatan", "VARCHAR(200) NULL");
  // Status "ditangguhkan" untuk akun yang dinonaktifkan super admin (aman diulang)
  await conn.query("ALTER TABLE users MODIFY status ENUM('menunggu','aktif','ditangguhkan') NOT NULL DEFAULT 'menunggu'");
  // Pembayaran online lewat Midtrans Snap: percobaan bayar, status transaksi dari Midtrans, dan penanda refund
  console.log("Melengkapi kolom pembayaran (Midtrans)…");
  await tambahKolomJikaBelum(conn, "pembayaran", "id_transaksi", "VARCHAR(64) NULL");
  await tambahKolomJikaBelum(conn, "pembayaran", "jenis_bayar", "VARCHAR(40) NULL");
  await tambahKolomJikaBelum(conn, "pembayaran", "percobaan", "INT NOT NULL DEFAULT 0");
  await tambahKolomJikaBelum(conn, "pembayaran", "disinkron_pada", "DATETIME NULL");
  await tambahKolomJikaBelum(conn, "pembayaran", "perlu_refund", "TINYINT(1) NOT NULL DEFAULT 0");

  const [[sudah]] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM users WHERE email = ?", [DEMO_EMAIL]);
  if (sudah.n > 0) {
    console.log("Data contoh sudah ada, dilewati.");
  } else {
    console.log("Mengisi data contoh…");
    const [toko] = await conn.query<mysql.ResultSetHeader>("INSERT INTO toko (nama, pemilik, lokasi, telepon) VALUES ('Warung Legenda', 'Siti Aminah', 'Blok A-12', '0812 3456 7890')");
    const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
    await conn.query("INSERT INTO users (nama, email, password_hash, role, status, toko_id) VALUES ('Siti Aminah', ?, ?, 'pedagang', 'aktif', ?)", [DEMO_EMAIL, hash, toko.insertId]);

    // Pesanan tidak lagi diisi data contoh: pesanan hanya berasal dari pembeli di aplikasi mobile.
    console.log(`Akun demo: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  }

  // Produk contoh dibuat terpisah agar tetap terisi walau akun demo sudah ada dari setup sebelumnya
  const [demo] = await conn.query<RowDataPacket[]>("SELECT toko_id FROM users WHERE email = ? AND toko_id IS NOT NULL", [DEMO_EMAIL]);
  if (demo[0]) {
    const [[ada]] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM produk WHERE toko_id = ?", [demo[0].toko_id]);
    if (ada.n === 0) {
      console.log("Mengisi produk contoh…");
      for (const [nama, kategori, harga, stok, aktif, foto] of produk) {
        await conn.query("INSERT INTO produk (toko_id, nama, kategori, harga, stok, aktif, foto) VALUES (?, ?, ?, ?, ?, ?, ?)", [demo[0].toko_id, nama, kategori, harga, stok, aktif ? 1 : 0, foto]);
      }
    }
  }

  const [[adaSuper]] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM users WHERE email = ?", [SUPER_EMAIL]);
  if (adaSuper.n === 0) {
    await conn.query("INSERT INTO users (nama, email, password_hash, role, status, toko_id) VALUES ('Super Admin', ?, ?, 'superadmin', 'aktif', NULL)", [SUPER_EMAIL, await bcrypt.hash(SUPER_PASSWORD, 10)]);
    console.log(`Akun super admin: ${SUPER_EMAIL}`);
  }

  for (const [kataKunci, min, maks] of hargaAcuan) {
    await conn.query("INSERT IGNORE INTO harga_acuan (kata_kunci, harga_min, harga_maks) VALUES (?, ?, ?)", [kataKunci, min, maks]);
  }

  // Basis pengetahuan asisten; aman diulang karena pertanyaan bersifat unik
  for (const [kategori, pertanyaan, jawaban] of faq) {
    await conn.query("INSERT IGNORE INTO faq (kategori, pertanyaan, jawaban) VALUES (?, ?, ?)", [kategori, pertanyaan, jawaban]);
  }

  // Pesanan yang dibuat sebelum tabel pembayaran ada diberi catatan pembayaran sesuai status lunasnya
  await conn.query(
    `INSERT INTO pembayaran (pesanan_id, metode, jumlah, status, dibayar_pada)
     SELECT o.id, o.metode, o.total + o.ongkir, IF(o.lunas = 1, 'berhasil', 'menunggu'), IF(o.lunas = 1, o.dibuat_pada, NULL)
       FROM pesanan o WHERE NOT EXISTS (SELECT 1 FROM pembayaran b WHERE b.pesanan_id = o.id)`,
  );

  await conn.end();
  console.log("Selesai.");
}

main().catch((e) => {
  console.error("Gagal:", e.code ?? "", e.message);
  process.exit(1);
});
