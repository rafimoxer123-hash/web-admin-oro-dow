import { Router } from "express";
import { daftarToko, detailToko, menuToko } from "../controllers/publicController";

// Tanpa login: untuk pembeli (aplikasi mobile)
const router = Router();

router.get("/stores", daftarToko);
router.get("/stores/:id", detailToko);
router.get("/stores/:id/products", menuToko);

export default router;
