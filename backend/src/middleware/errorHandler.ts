import type { ErrorRequestHandler, RequestHandler } from "express";
import { AppError } from "../errors";
import { fail } from "../controllers/helpers";

function bodyParserError(error: unknown) {
  if (!(error instanceof Error) || !("type" in error)) return null;

  if (error.type === "entity.parse.failed") {
    return { statusCode: 400, code: "INVALID_JSON", message: "Format JSON tidak valid." };
  }
  if (error.type === "entity.too.large") {
    return { statusCode: 413, code: "PAYLOAD_TOO_LARGE", message: "Ukuran data terlalu besar." };
  }
  return null;
}

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, "NOT_FOUND", "Endpoint tidak ditemukan."));
};

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) return next(error);

  const parsedError = bodyParserError(error);
  const knownError = error instanceof AppError;
  const statusCode = parsedError?.statusCode ?? (knownError ? error.statusCode : 500);
  const code = parsedError?.code ?? (knownError ? error.code : "INTERNAL");

  if (statusCode >= 500) {
    req.log.error({ err: error, code }, "Permintaan gagal diproses");
  } else {
    req.log.warn({ statusCode, code }, "Permintaan ditolak");
  }

  const message = parsedError?.message
    ?? (error instanceof AppError && statusCode < 500 ? error.message : "Terjadi kesalahan pada server.");

  return res.status(statusCode).json({ ...fail(message), code, requestId: req.id });
};
