import { Router } from "express";
import { daftar, statistik, tambah, ubah } from "../controllers/productController";
import { requireAuth } from "../middleware/auth";

const router = Router();
router.use(requireAuth);

router.get("/", daftar);
router.get("/stats", statistik);
router.post("/", tambah);
router.patch("/:id", ubah);

export default router;
