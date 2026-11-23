import { Router } from "express";
import { beranda, cekKesehatan, daftarPengguna } from "../controllers/systemController";
import { requireAuth, requireRole } from "../middleware/auth";

const router = Router();

router.get("/", beranda);
router.get("/api/health", cekKesehatan);
router.get("/api/users", requireAuth, requireRole("admin", "superadmin"), daftarPengguna);

export default router;
