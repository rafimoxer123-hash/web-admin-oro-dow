import { LogAuditModel } from "../models/logAuditModel";
import { logger } from "./logger";

/** Mencatat aktivitas penting ke log_audit. Kegagalan mencatat tidak boleh menggagalkan permintaan. */
export async function catatAudit(userId: number | null, aksi: string, objek: string, objekId: number | null, detail?: string) {
  try {
    await LogAuditModel.catat(userId, aksi, objek, objekId, detail ?? null);
  } catch (error) {
    logger.error({ err: error, userId, aksi, objek, objekId }, "Gagal mencatat audit");
  }
}
