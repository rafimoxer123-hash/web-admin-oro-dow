import { Router } from "express";
import { daftar, ubahStatus } from "../controllers/merchantController";
import { requireAuth, requireRole } from "../middleware/auth";

const router = Router();
router.use(requireAuth, requireRole("admin", "superadmin"));

router.get("/", daftar);
router.patch("/:id/status", ubahStatus);

export default router;
