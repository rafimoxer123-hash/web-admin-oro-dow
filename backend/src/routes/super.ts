import { Router } from "express";
import { daftar as daftarPengguna, ubahStatus as ubahStatusAkun } from "../controllers/superUserController";
import { daftarAudit, daftarHarga, hapusHarga, tambahHarga, ubahHarga } from "../controllers/superSistemController";
import { daftar as daftarToko, detail as detailToko, ringkasan, ubah as ubahToko, ubahStatus as ubahStatusToko } from "../controllers/superTokoController";
import { ulasanSuper } from "../controllers/ulasanController";
import { requireAuth, requireRole } from "../middleware/auth";

// Khusus super admin: melihat dan mengelola seluruh toko, akun, harga acuan, dan log audit
const router = Router();
router.use(requireAuth, requireRole("superadmin"));

router.get("/overview", ringkasan);

router.get("/stores", daftarToko);
router.get("/stores/:id", detailToko);
router.patch("/stores/:id", ubahToko);
router.patch("/stores/:id/status", ubahStatusToko);

router.get("/users", daftarPengguna);
router.patch("/users/:id/status", ubahStatusAkun);

router.get("/audit", daftarAudit);

router.get("/reviews", ulasanSuper);

router.get("/price-ranges", daftarHarga);
router.post("/price-ranges", tambahHarga);
router.patch("/price-ranges/:id", ubahHarga);
router.delete("/price-ranges/:id", hapusHarga);

export default router;
