import { Router } from "express";
import { izinUnggahFoto, profil, ubahFoto, ubahInfo } from "../controllers/storeController";
import { ulasanTokoSaya } from "../controllers/ulasanController";
import { requireAuth, requireRole } from "../middleware/auth";

const router = Router();
router.use(requireAuth);

router.get("/", profil);
router.get("/reviews", requireRole("pedagang"), ulasanTokoSaya);
router.post("/photo/presign", requireRole("pedagang"), izinUnggahFoto);
router.post("/photo", requireRole("pedagang"), ubahFoto);
router.patch("/info", requireRole("pedagang"), ubahInfo);

export default router;
