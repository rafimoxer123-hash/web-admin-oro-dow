import "dotenv/config";
import { randomUUID } from "node:crypto";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { AppError } from "./errors";
import { jwtSecret } from "./middleware/auth";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import assistantRoutes from "./routes/assistant";
import authRoutes from "./routes/auth";
import buyerRoutes from "./routes/buyer";
import insightRoutes from "./routes/insights";
import merchantRoutes from "./routes/merchants";
import orderRoutes from "./routes/orders";
import priceReferenceRoutes from "./routes/price-reference";
import productRoutes from "./routes/products";
import publicRoutes from "./routes/public";
import reportRoutes from "./routes/reports";
import storeRoutes from "./routes/store";
import superRoutes from "./routes/super";
import systemRoutes from "./routes/system";
import { logger } from "./services/logger";
import { FOLDER_UNGGAHAN } from "./services/upload";

// Alur permintaan: routes (jalur + middleware) → controllers (validasi dan logika) → models (kueri database)

jwtSecret(); // gagal lebih awal jika JWT_SECRET belum diatur

const app = express();
const PORT = process.env.PORT || 5000;

const originsEnv = process.env.CORS_ORIGINS?.trim();
if (!originsEnv && process.env.NODE_ENV === "production") {
  throw new Error("CORS_ORIGINS wajib diatur di production.");
}
const allowedOrigins = new Set(
  (originsEnv || "http://localhost:3000,http://127.0.0.1:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

const trustedProxy = process.env.TRUST_PROXY?.trim();
if (trustedProxy) {
  app.set("trust proxy", /^\d+$/.test(trustedProxy) ? Number(trustedProxy) : trustedProxy);
}

app.use(pinoHttp({
  logger,
  serializers: {
    req: (req) => ({
      id: req.id,
      method: req.method,
      url: req.url?.split("?")[0],
    }),
  },
  genReqId: (_req, res) => {
    const requestId = randomUUID();
    res.setHeader("X-Request-Id", requestId);
    return requestId;
  },
  customLogLevel: (_req, res, error) => {
    if (error || res.statusCode >= 500) return "error";
    if (res.statusCode >= 400) return "warn";
    return "info";
  },
}));
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  xFrameOptions: { action: "deny" },
  ...(process.env.NODE_ENV === "production" ? {} : { hsts: false }),
}));
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new AppError(403, "ORIGIN_NOT_ALLOWED", "Origin tidak diizinkan."));
  },
}));
app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({
    status: "error",
    code: "RATE_LIMITED",
    message: "Terlalu banyak permintaan. Silakan coba lagi beberapa saat.",
    requestId: req.id,
  }),
}));
// Unggah foto dikirim sebagai base64 (maks. 2 MB berkas ≈ 2,8 MB teks), jadi batasnya dinaikkan hanya untuk jalur ini
app.use("/api/store/photo", express.json({ limit: "3mb" }));
app.use("/api/products", express.json({ limit: "3mb" }));
app.use(express.json());

// Foto toko dan produk yang diunggah pedagang; tipe isi dikunci agar tidak dieksekusi browser sebagai halaman
app.use("/uploads", express.static(FOLDER_UNGGAHAN, { maxAge: "7d", setHeaders: (res) => res.setHeader("X-Content-Type-Options", "nosniff") }));

app.use(systemRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/buyer", buyerRoutes);
app.use("/api/assistant", assistantRoutes);
app.use("/api/insights", insightRoutes);
app.use("/api/merchants", merchantRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/price-reference", priceReferenceRoutes);
app.use("/api/products", productRoutes);
app.use("/api/public", publicRoutes);
app.use("/api/store", storeRoutes);
app.use("/api/super", superRoutes);
app.use("/api/reports", reportRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => logger.info({ port: PORT }, "Server Express berjalan"));
