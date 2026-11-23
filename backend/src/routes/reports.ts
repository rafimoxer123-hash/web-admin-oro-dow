import { Router } from "express";
import { dashboard, keuangan } from "../controllers/reportController";
import { requireAuth } from "../middleware/auth";

const router = Router();
router.use(requireAuth);

router.get("/finance", keuangan);
router.get("/dashboard", dashboard);

export default router;
