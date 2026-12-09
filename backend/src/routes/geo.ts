import { Router } from "express";
import rateLimit from "express-rate-limit";
import { autocomplete, detailPlace, reverse } from "../controllers/geoController";
import { fail } from "../controllers/helpers";

// Pencarian alamat (aplikasi pembeli). Tanpa login, tetapi dibatasi per IP agar kuota dan
// tagihan Google Maps tidak bisa dihabiskan; aktif juga saat development (batasnya longgar).
// Jalur ini tidak ikut pembatas global /api (index.ts), jadi geser peta dan ketikan pencarian tidak
// menghabiskan jatah login/checkout. Total panggilan ke Google per endpoint juga dibatasi per hari
// untuk seluruh server (GEO_DAILY_LIMIT, services/googleMaps.ts).
const router = Router();

router.use(rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({
    ...fail("Terlalu banyak pencarian alamat. Coba lagi beberapa menit lagi."),
    code: "RATE_LIMITED",
    requestId: req.id,
  }),
}));

router.get("/autocomplete", autocomplete);
router.get("/place/:placeId", detailPlace);
router.get("/reverse", reverse);

export default router;
