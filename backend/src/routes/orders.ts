import { Router } from "express";
import { batal, info, panggil, tarif } from "../controllers/kurirController";
import { daftar, detail, ubahStatus } from "../controllers/orderController";
import { requireAuth } from "../middleware/auth";

const router = Router();
router.use(requireAuth);

router.get("/", daftar);
// Kurir on-demand (GoSend/GrabExpress lewat Biteship) untuk pesanan toko yang login
router.get("/:kode/kurir", info);
router.get("/:kode/kurir/tarif", tarif);
router.post("/:kode/kurir", panggil);
router.post("/:kode/kurir/batal", batal);
router.get("/:kode", detail);
router.patch("/:kode/status", ubahStatus);

export default router;
