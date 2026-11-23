import { Router } from "express";
import { buat, terbaru, tinjau } from "../controllers/insightController";
import { requireAuth, requireRole } from "../middleware/auth";

const router = Router();
router.use(requireAuth, requireRole("pedagang"));

router.get("/", terbaru);
router.post("/", buat);
router.patch("/:id/status", tinjau);

export default router;
