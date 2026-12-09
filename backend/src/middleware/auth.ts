import { createSecretKey, type KeyObject } from "node:crypto";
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

let kunciTersimpan: { rahasia: string; kunci: KeyObject } | null = null;

/**
 * JWT_SECRET sebagai KeyObject untuk jwt.verify, dibuat ulang hanya bila nilainya berubah. Dengan rahasia berupa string,
 * jsonwebtoken mencoba createPublicKey() dulu (selalu gagal) pada setiap verifikasi sehingga beberapa kali lebih mahal,
 * padahal pembatas permintaan memverifikasi token di hampir setiap permintaan /api yang membawanya. Algoritme yang
 * diterima tetap sama (HS256/384/512 untuk kunci rahasia).
 */
function kunciVerifikasi(): KeyObject {
  const rahasia = jwtSecret();
  if (kunciTersimpan?.rahasia !== rahasia) kunciTersimpan = { rahasia, kunci: createSecretKey(Buffer.from(rahasia)) };
  return kunciTersimpan.kunci;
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

/**
 * Id akun dari header Authorization "Bearer <token>" bila tanda tangan dan bentuk klaimnya sah, tanpa memeriksa database;
 * selain itu null. Hanya untuk kunci pembatas permintaan (middleware/pembatas.ts): hak akses tetap diputuskan autentikasi.
 */
export function idAkunDariBearer(header: string | undefined): number | null {
  if (!header?.startsWith("Bearer ")) return null;
  try {
    const verified = jwt.verify(header.slice(7), kunciVerifikasi());
    return isAuthClaims(verified) ? verified.id : null;
  } catch {
    return null;
  }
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
      const verified = jwt.verify(token, kunciVerifikasi());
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
