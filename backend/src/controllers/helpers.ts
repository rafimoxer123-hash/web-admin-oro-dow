import type { Request, Response } from "express";
import { logger } from "../services/logger";

/** Bentuk respons galat seragam; `errors` berisi pesan per kolom bila ada. */
export const fail = (message: string, errors?: Record<string, string>) => ({ status: "error", message, ...(errors ? { errors } : {}) });

/** Mencatat galat tak terduga di server dan membalas 500 tanpa membocorkan detailnya. */
export function galatServer(res: Response, error: unknown) {
  const requestId = res.getHeader("X-Request-Id");
  logger.error({ err: error, requestId }, "Permintaan gagal diproses");
  return res.status(500).json({ ...fail("Terjadi kesalahan pada server."), code: "INTERNAL", requestId });
}

/** Id toko pengguna yang login (0 bila akun tidak punya toko, mis. pengelola pasar). */
export const tokoDari = (req: Request) => req.user!.tokoId ?? 0;

export function integerQuery(value: unknown, fallback: number, min: number, max: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max ? parsed : null;
}
