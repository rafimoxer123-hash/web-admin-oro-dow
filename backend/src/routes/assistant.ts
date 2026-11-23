import { Router } from "express";
import { tanya } from "../controllers/assistantController";
import { requireAuth, requireRole } from "../middleware/auth";

const router = Router();
router.use(requireAuth, requireRole("pedagang"));

router.post("/ask", tanya);

export default router;
