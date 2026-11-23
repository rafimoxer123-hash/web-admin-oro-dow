import { Router } from "express";
import { daftarAlamat, hapusAlamat, jadikanUtama, tambahAlamat } from "../controllers/alamatController";
import { buatPesanan, daftar, daftarPesanan, detailPesanan, aturUlangSandi, kirimUlang, logout, lupaSandi, masuk, masukGoogle, saya, verifikasi } from "../controllers/pembeliController";
import { requireAuthPembeli } from "../middleware/auth";

// Untuk pembeli (aplikasi mobile). Daftar dan masuk terbuka; sisanya butuh token pembeli.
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
router.get("/orders/:kode", detailPesanan);
router.get("/addresses", daftarAlamat);
router.post("/addresses", tambahAlamat);
router.patch("/addresses/:id/primary", jadikanUtama);
router.delete("/addresses/:id", hapusAlamat);

export default router;
