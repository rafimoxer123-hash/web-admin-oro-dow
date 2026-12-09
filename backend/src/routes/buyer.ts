import { Router } from "express";
import { daftarAlamat, hapusAlamat, jadikanUtama, tambahAlamat } from "../controllers/alamatController";
import { batalPesanan, buatPesanan, daftar, daftarPesanan, detailPesanan, aturUlangSandi, kirimUlang, logout, lupaSandi, masuk, masukGoogle, saya, verifikasi } from "../controllers/pembeliController";
import { buatPembayaranMidtrans, buatPembayaranMidtransCore, sinkronPembayaranMidtrans } from "../controllers/paymentController";
import { beriRating, ratingSaya } from "../controllers/ulasanController";
import { requireAuthPembeli } from "../middleware/auth";
import { batasStatusPembeli } from "../middleware/pembatas";

// Untuk pembeli (aplikasi mobile). Daftar dan masuk terbuka; sisanya butuh token pembeli.
// Jalur terbuka di bawah ini dihitung pembatas global per IP walau membawa token; jalur terbuka baru juga harus
// dicantumkan di JALUR_TANPA_LOGIN (middleware/pembatas.ts).
const router = Router();

router.post("/register", daftar);
router.post("/login", masuk);
router.post("/google", masukGoogle);
router.post("/verify", verifikasi);
router.post("/resend", kirimUlang);
router.post("/forgot", lupaSandi);
router.post("/reset", aturUlangSandi);

router.use(requireAuthPembeli);
router.post("/logout", logout);
router.get("/me", saya);
router.post("/orders", buatPesanan);
router.get("/orders", daftarPesanan);
// Detail pesanan dan cek status bayar dipanggil berulang selama pembeli menunggu pembayaran: selain jatah global per akun
// (index.ts), dibatasi 40 permintaan per menit per akun pembeli (gabungan keduanya) di production
router.get("/orders/:kode", batasStatusPembeli, detailPesanan);
router.post("/orders/:kode/cancel", batalPesanan);
// Pembayaran online: Snap (redirect), Core API (QRIS / GoPay / VA in-app), dan cek status ke Midtrans
router.post("/orders/:kode/payment/midtrans", buatPembayaranMidtrans);
router.post("/orders/:kode/payment/midtrans/core", buatPembayaranMidtransCore);
router.post("/orders/:kode/payment/midtrans/sync", batasStatusPembeli, sinkronPembayaranMidtrans);
router.get("/addresses", daftarAlamat);
router.post("/addresses", tambahAlamat);
router.patch("/addresses/:id/primary", jadikanUtama);
router.delete("/addresses/:id", hapusAlamat);
router.get("/stores/:id/rating", ratingSaya);
router.put("/stores/:id/rating", beriRating);

export default router;