import { Router } from "express";
import { login, logout, register } from "../controllers/authController";
import { requireAuth } from "../middleware/auth";

const router = Router();

// Masuk dan daftar terbuka: dihitung pembatas global per IP walau membawa token; jalur terbuka baru juga harus
// dicantumkan di JALUR_TANPA_LOGIN (middleware/pembatas.ts)
router.post("/login", login);
router.post("/register", register);
router.post("/logout", requireAuth, logout);

export default router;
