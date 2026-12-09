-- Skema database Pasar Oro-Oro Dowo (MySQL). Aman dijalankan berulang (IF NOT EXISTS).
-- Jalankan lewat: npm run db:setup

CREATE TABLE IF NOT EXISTS toko (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  nama         VARCHAR(120) NOT NULL,
  pemilik      VARCHAR(120) NOT NULL,
  lokasi       VARCHAR(60)  NOT NULL,
  telepon      VARCHAR(30)  NULL,
  dibuat_pada  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Tabel users sudah ada di proyek (id, nama, role). Kolom tambahan untuk login
-- (email, password_hash, status, toko_id) ditambahkan oleh skrip setup-db jika belum ada.
CREATE TABLE IF NOT EXISTS users (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  nama           VARCHAR(120) NOT NULL,
  email          VARCHAR(150) NULL UNIQUE,
  password_hash  VARCHAR(255) NULL,
  role           VARCHAR(30)  NOT NULL DEFAULT 'pedagang',
  status         ENUM('menunggu','aktif','ditangguhkan') NOT NULL DEFAULT 'menunggu',
  toko_id        INT NULL,
  auth_version   INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS produk (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  toko_id      INT          NOT NULL,
  nama         VARCHAR(120) NOT NULL,
  kategori     ENUM('Makanan utama','Lauk & pendamping','Minuman','Jajanan pasar') NOT NULL,
  harga        INT          NOT NULL,
  stok         INT          NOT NULL DEFAULT 0,
  aktif        TINYINT(1)   NOT NULL DEFAULT 1,
  foto         VARCHAR(255) NULL,
  dibuat_pada  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_produk_toko (toko_id),
  CONSTRAINT fk_produk_toko FOREIGN KEY (toko_id) REFERENCES toko (id)
);

CREATE TABLE IF NOT EXISTS pesanan (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  kode         VARCHAR(20)  NOT NULL UNIQUE,
  toko_id      INT          NOT NULL,
  pembeli      VARCHAR(120) NOT NULL,
  metode       VARCHAR(40)  NOT NULL,
  lunas        TINYINT(1)   NOT NULL DEFAULT 0,
  status       ENUM('Baru','Diproses','Selesai','Dibatalkan') NOT NULL DEFAULT 'Baru',
  total        INT          NOT NULL,
  dibuat_pada  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pesanan_toko_status (toko_id, status),
  CONSTRAINT fk_pesanan_toko FOREIGN KEY (toko_id) REFERENCES toko (id)
);

CREATE TABLE IF NOT EXISTS pesanan_item (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  pesanan_id  INT          NOT NULL,
  produk_id   INT          NULL,
  nama        VARCHAR(120) NOT NULL,
  qty         INT          NOT NULL,
  harga       INT          NOT NULL,
  CONSTRAINT fk_item_pesanan FOREIGN KEY (pesanan_id) REFERENCES pesanan (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pengeluaran (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  toko_id     INT          NOT NULL,
  keterangan  VARCHAR(160) NOT NULL,
  kategori    ENUM('Bahan baku','Operasional','Sewa lapak') NOT NULL,
  metode      VARCHAR(40)  NOT NULL DEFAULT 'Tunai',
  jumlah      INT          NOT NULL,
  tanggal     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pengeluaran_toko_tanggal (toko_id, tanggal),
  CONSTRAINT fk_pengeluaran_toko FOREIGN KEY (toko_id) REFERENCES toko (id)
);

-- Hasil analisis AI (insight keuangan dan jawaban asisten). `keluaran` adalah JSON yang sudah divalidasi skema.
CREATE TABLE IF NOT EXISTS hasil_ai (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  toko_id        INT          NOT NULL,
  user_id        INT          NOT NULL,
  jenis          ENUM('insight','faq') NOT NULL,
  periode        VARCHAR(7)   NULL,
  masukan        TEXT         NOT NULL,
  keluaran       JSON         NOT NULL,
  sumber         VARCHAR(40)  NOT NULL,
  status         ENUM('draf','disetujui','ditolak') NOT NULL DEFAULT 'draf',
  dibuat_pada    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ditinjau_pada  DATETIME     NULL,
  INDEX idx_hasil_ai_toko (toko_id, jenis, dibuat_pada),
  CONSTRAINT fk_hasil_ai_toko FOREIGN KEY (toko_id) REFERENCES toko (id)
);

-- Jejak aktivitas penting (pembuatan dan peninjauan hasil AI, verifikasi pedagang, dst.)
CREATE TABLE IF NOT EXISTS log_audit (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT          NULL,
  aksi         VARCHAR(60)  NOT NULL,
  objek        VARCHAR(40)  NOT NULL,
  objek_id     INT          NULL,
  detail       VARCHAR(255) NULL,
  dibuat_pada  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_waktu (dibuat_pada)
);

-- Basis pengetahuan asisten (RAG): satu baris per topik bantuan.
CREATE TABLE IF NOT EXISTS faq (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  kategori    VARCHAR(60)  NOT NULL,
  pertanyaan  VARCHAR(200) NOT NULL UNIQUE,
  jawaban     TEXT         NOT NULL
);

-- Rentang harga wajar per jenis produk (acuan pasar). Pencocokan: kata kunci terpanjang yang ada di nama produk.
CREATE TABLE IF NOT EXISTS harga_acuan (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  kata_kunci VARCHAR(60) NOT NULL UNIQUE,
  harga_min  INT         NOT NULL,
  harga_maks INT         NOT NULL
);

-- Pembayaran per pesanan. Satu baris per pesanan; kolom penyedia/referensi/kode_bayar diisi saat terhubung ke payment gateway.
-- Midtrans Snap: referensi = order_id percobaan bayar terkini ("<kode>-<waktu base36>"; sesi lama memakai kode pesanan),
-- kode_bayar = redirect_url Snap, percobaan = jumlah sesi Snap yang pernah dibuat, id_transaksi/jenis_bayar = transaction_id
-- dan payment_type dari Midtrans, disinkron_pada = terakhir status ditanyakan ke Midtrans, perlu_refund = uang masuk
-- untuk pesanan yang sudah dibatalkan (dikembalikan manual oleh admin pasar).
-- kedaluwarsa_pada = batas bayar pesanan non-COD; lewat batas tanpa dibayar, pesanan dibatalkan otomatis (NULL = tanpa batas).
CREATE TABLE IF NOT EXISTS pembayaran (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  pesanan_id        INT          NOT NULL UNIQUE,
  metode            VARCHAR(40)  NOT NULL,
  jumlah            INT          NOT NULL,
  status            ENUM('menunggu','berhasil','gagal','kedaluwarsa') NOT NULL DEFAULT 'menunggu',
  penyedia          VARCHAR(30)  NOT NULL DEFAULT 'manual',
  referensi         VARCHAR(80)  NULL,
  kode_bayar        VARCHAR(255) NULL,
  kedaluwarsa_pada  DATETIME     NULL,
  dibayar_pada      DATETIME     NULL,
  id_transaksi      VARCHAR(64)  NULL,
  jenis_bayar       VARCHAR(40)  NULL,
  percobaan         INT          NOT NULL DEFAULT 0,
  disinkron_pada    DATETIME     NULL,
  perlu_refund      TINYINT(1)   NOT NULL DEFAULT 0,
  dibuat_pada       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pembayaran_referensi (referensi),
  CONSTRAINT fk_pembayaran_pesanan FOREIGN KEY (pesanan_id) REFERENCES pesanan (id) ON DELETE CASCADE
);

-- Kode verifikasi email pembeli (6 digit). Yang disimpan hanya hash-nya; kedaluwarsa 10 menit, maksimal 5 kali salah.
CREATE TABLE IF NOT EXISTS verifikasi_email (
  user_id           INT          NOT NULL PRIMARY KEY,
  kode_hash         CHAR(64)     NOT NULL,
  kedaluwarsa_pada  DATETIME     NOT NULL,
  percobaan         INT          NOT NULL DEFAULT 0,
  dikirim_pada      DATETIME     NOT NULL,
  kirim_jam         INT          NOT NULL DEFAULT 1,
  jendela_mulai     DATETIME     NOT NULL,
  CONSTRAINT fk_verifikasi_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

-- Alamat tersimpan tiap akun pembeli. lat/lng opsional (dari "lokasi saya"), dipakai untuk membuka titik tepat di Google Maps.
CREATE TABLE IF NOT EXISTS alamat_pembeli (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT           NOT NULL,
  label        VARCHAR(40)   NOT NULL,
  alamat       VARCHAR(200)  NOT NULL,
  detail       VARCHAR(160)  NULL,
  lat          DECIMAL(9,6)  NULL,
  lng          DECIMAL(9,6)  NULL,
  utama        TINYINT(1)    NOT NULL DEFAULT 0,
  dibuat_pada  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_alamat_user (user_id),
  CONSTRAINT fk_alamat_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

-- Rating toko dari pembeli (aplikasi mobile). Satu pembeli satu rating per toko; mengirim ulang berarti mengubahnya.
CREATE TABLE IF NOT EXISTS ulasan_toko (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  toko_id        INT           NOT NULL,
  user_id        INT           NOT NULL,
  rating         TINYINT       NOT NULL,
  komentar       VARCHAR(300)  NULL,
  dibuat_pada    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diubah_pada    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ulasan_toko_user (toko_id, user_id),
  CONSTRAINT chk_ulasan_rating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT fk_ulasan_toko FOREIGN KEY (toko_id) REFERENCES toko (id) ON DELETE CASCADE,
  CONSTRAINT fk_ulasan_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

-- Pemanggilan kurir on-demand (GoSend/GrabExpress lewat Biteship, atau simulasi saat pengembangan). Satu baris per
-- pemesanan kurir; satu pesanan bisa punya beberapa (mis. setelah dibatalkan), yang terbaru yang ditampilkan.
-- id_eksternal = id order Biteship ("SIM-<id>" untuk simulasi). riwayat = larik JSON {status, waktu} urut waktu.
-- Kolom waktu diisi backend (bukan ON UPDATE) agar penyegaran yang tidak mengubah apa pun tidak menggeser diperbarui_pada.
CREATE TABLE IF NOT EXISTS pengiriman (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  pesanan_id       INT           NOT NULL,
  penyedia         ENUM('biteship','simulasi') NOT NULL,
  kurir            VARCHAR(20)   NOT NULL,
  layanan          VARCHAR(30)   NOT NULL,
  id_eksternal     VARCHAR(64)   NULL UNIQUE,
  nomor_resi       VARCHAR(80)   NULL,
  tracking_id      VARCHAR(80)   NULL,
  status           VARCHAR(30)   NOT NULL DEFAULT 'confirmed',
  harga            INT           NOT NULL DEFAULT 0,
  driver_nama      VARCHAR(120)  NULL,
  driver_telepon   VARCHAR(30)   NULL,
  driver_plat      VARCHAR(30)   NULL,
  driver_foto      VARCHAR(500)  NULL,
  link_lacak       VARCHAR(500)  NULL,
  riwayat          JSON          NOT NULL,
  alasan_batal     VARCHAR(200)  NULL,
  disinkron_pada   DATETIME      NULL,
  dibuat_pada      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pengiriman_pesanan (pesanan_id, id),
  CONSTRAINT fk_pengiriman_pesanan FOREIGN KEY (pesanan_id) REFERENCES pesanan (id) ON DELETE CASCADE
);
