import { Router } from "express";
import { daftar, hapus, statistik, tambah, ubah } from "../controllers/productController";
import { requireAuth } from "../middleware/auth";

const router = Router();
router.use(requireAuth);

router.get("/", daftar);
router.get("/stats", statistik);
router.post("/", tambah);
router.patch("/:id", ubah);
router.delete("/:id", hapus);

export default router;