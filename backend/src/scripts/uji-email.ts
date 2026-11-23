import "dotenv/config";
import { emailAktif, kirimKodeVerifikasi } from "../services/email";

// Menguji pengaturan SMTP: mengirim satu email contoh ke alamat yang diberikan.
// Jalankan: npm run email:uji -- alamat@gmail.com

async function main() {
  const tujuan = process.argv[2];
  if (!tujuan || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(tujuan)) {
    console.error("Pakai: npm run email:uji -- alamat-tujuan@gmail.com");
    process.exit(1);
  }
  if (!emailAktif()) {
    console.error("SMTP_HOST belum diisi di backend/.env. Isi SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM lalu coba lagi.");
    process.exit(1);
  }
  console.log(`Mengirim email uji ke ${tujuan} lewat ${process.env.SMTP_HOST}:${process.env.SMTP_PORT ?? 465} sebagai ${process.env.SMTP_USER}…`);
  await kirimKodeVerifikasi(tujuan, "Penguji", "123456", 10);
  console.log("Berhasil terkirim. Periksa kotak masuk (dan folder Spam) alamat tujuan.");
}

main().catch((e) => {
  const kode = (e as { code?: string }).code;
  console.error("Gagal mengirim:", kode ?? "", (e as Error).message);
  if (kode === "EAUTH") console.error("→ Nama pengguna atau sandi aplikasi salah. Pastikan SMTP_PASS adalah 'Sandi aplikasi' 16 huruf dari Google, bukan sandi akun Gmail.");
  if (kode === "ESOCKET" || kode === "ETIMEDOUT" || kode === "ECONNECTION") console.error("→ Tidak bisa terhubung ke server SMTP. Periksa SMTP_HOST/SMTP_PORT dan koneksi internet.");
  process.exit(1);
});
