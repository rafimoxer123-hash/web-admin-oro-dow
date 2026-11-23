import { Router } from "express";
import { daftar, detail, ubahStatus } from "../controllers/orderController";
import { requireAuth } from "../middleware/auth";

const router = Router();
router.use(requireAuth);

router.get("/", daftar);
router.get("/:kode", detail);
router.patch("/:kode/status", ubahStatus);

export default router;
