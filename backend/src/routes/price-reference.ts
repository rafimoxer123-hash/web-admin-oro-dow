import { Router } from "express";
import { cari } from "../controllers/priceReferenceController";
import { requireAuth, requireRole } from "../middleware/auth";

const router = Router();
router.use(requireAuth, requireRole("pedagang"));

router.get("/", cari);

export default router;
