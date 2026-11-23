import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { UserModel } from "../models/userModel";
import { logger } from "../services/logger";
import type { AuthUser } from "../types";

export function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET belum diatur di backend/.env");
  return secret;
}

/** Peran pembeli (aplikasi mobile). Token pembeli tidak berlaku di endpoint pedagang dan pengelola, begitu juga sebaliknya. */
export const PERAN_PEMBELI = "pembeli";

type AuthClaims = jwt.JwtPayload & { id: number; role: string; authVersion?: number };

function isAuthClaims(payload: string | jwt.JwtPayload): payload is AuthClaims {
  if (typeof payload !== "object" || payload === null) return false;
  if (typeof payload.id !== "number" || !Number.isSafeInteger(payload.id) || payload.id < 1) return false;
  if (typeof payload.role !== "string") return false;
  return payload.authVersion === undefined
    || (typeof payload.authVersion === "number" && Number.isSafeInteger(payload.authVersion) && payload.authVersion >= 0);
}

/** Membuat middleware autentikasi: memeriksa token, lalu status akun ke database, lalu apakah peran diizinkan. */
function autentikasi(bolehPembeli: boolean) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) {
      return res.status(401).json({ status: "error", message: "Belum login." });
    }

    let payload: AuthClaims;
    try {
      const verified = jwt.verify(token, jwtSecret());
      if (!isAuthClaims(verified)) {
        return res.status(401).json({ status: "error", message: "Token sesi tidak valid." });
      }
      payload = verified;
    } catch {
      return res.status(401).json({ status: "error", message: "Sesi berakhir, silakan masuk lagi." });
    }

    // Data akun terbaru mencegah token lama mempertahankan role, toko, atau sesi yang sudah dicabut.
    let role: string;
    let tokoId: number | null;
    try {
      const akun = await UserModel.authInfoById(payload.id);
      if (!akun) return res.status(401).json({ status: "error", message: "Akun tidak ditemukan. Silakan masuk lagi." });
      if (akun.auth_version !== (payload.authVersion ?? 0) || akun.role !== payload.role) {
        return res.status(401).json({ status: "error", message: "Sesi berakhir, silakan masuk lagi." });
      }
      if (akun.status !== "aktif") return res.status(403).json({ status: "error", message: "Akun Anda tidak aktif. Hubungi pengelola pasar." });
      if ((akun.role === PERAN_PEMBELI) !== bolehPembeli) {
        return res.status(403).json({ status: "error", message: "Anda tidak memiliki akses ke fitur ini." });
      }
      role = akun.role;
      tokoId = akun.toko_id;
    } catch (error) {
      logger.error({ err: error, requestId: req.id }, "Gagal memeriksa status akun");
      return res.status(500).json({ status: "error", code: "INTERNAL", message: "Terjadi kesalahan pada server.", requestId: req.id });
    }

    req.user = { id: payload.id, role, tokoId };
    next();
  };
}

/** Untuk pedagang, pengelola, dan super admin. Menolak token pembeli. */
export const requireAuth = autentikasi(false);

/** Khusus pembeli (aplikasi mobile). Menolak token pedagang dan pengelola. */
export const requireAuthPembeli = autentikasi(true);

/** Membatasi endpoint untuk peran tertentu (dipasang setelah requireAuth). */
export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ status: "error", message: "Anda tidak memiliki akses ke fitur ini." });
    }
    next();
  };
}
