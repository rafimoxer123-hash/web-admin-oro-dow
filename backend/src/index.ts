import "dotenv/config";
import { randomUUID } from "node:crypto";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { kunciMapsSamaDenganServer } from "./config";
import { AppError } from "./errors";
import { jwtSecret } from "./middleware/auth";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { batasGlobal } from "./middleware/pembatas";
import assistantRoutes from "./routes/assistant";
import authRoutes from "./routes/auth";
import buyerRoutes from "./routes/buyer";
import geoRoutes from "./routes/geo";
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
import { mulaiPenyapuPembayaran } from "./services/pembayaran";
import { FOLDER_UNGGAHAN } from "./services/upload";

// Alur permintaan: routes (jalur + middleware) → controllers (validasi dan logika) → models (kueri database)

jwtSecret(); // gagal lebih awal jika JWT_SECRET belum diatur
if (kunciMapsSamaDenganServer()) {
  // Server tetap berjalan; kunciMapsBrowser() membalas null agar kunci server tidak bocor lewat /api/public/maps-config
  logger.error("GOOGLE_MAPS_BROWSER_KEY tidak boleh sama dengan GOOGLE_MAPS_SERVER_KEY. Kunci browser tidak dikirim ke aplikasi (peta web tidak tampil); buat dua kunci terpisah di Google Cloud Console.");
}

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
// Khusus development: semua port localhost/127.0.0.1 diizinkan, karena
// `flutter run -d chrome` tanpa --web-port memakai port acak. Production
// tetap hanya menerima origin yang tercantum di CORS_ORIGINS.
const ORIGIN_LOKAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;
const izinkanLokal = process.env.NODE_ENV !== "production";

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    if (izinkanLokal && ORIGIN_LOKAL.test(origin)) return callback(null, true);
    return callback(new AppError(403, "ORIGIN_NOT_ALLOWED", "Origin tidak diizinkan."));
  },
}));
// Pembatas global (production), per 15 menit: 1500 permintaan per akun untuk token yang sah di endpoint yang memakai login
// (dashboard memanggil backend dari server Next, jadi semua pedagang tampak dari satu IP), 100 per IP untuk selain itu,
// termasuk endpoint tanpa login (masuk, daftar, /api/public) walau membawa token. Tidak dihitung: /api/geo (pembatas
// sendiri) dan webhook Midtrans. Rinciannya: batasGlobal, jalurTanpaLogin, dan tanpaBatasGlobal di middleware/pembatas.ts.
app.use("/api", batasGlobal);
// Unggah foto dikirim sebagai base64 (maks. 2 MB berkas ≈ 2,8 MB teks), jadi batasnya dinaikkan hanya untuk jalur ini
app.use("/api/store/photo", express.json({ limit: "3mb" }));
app.use("/api/products", express.json({ limit: "3mb" }));
// Webhook Biteship dibaca mentah (apa pun Content-Type-nya) dan diurai di controller: ping pendaftaran webhook
// tidak berisi apa pun dan harus tetap dibalas 200, bukan ditolak parser JSON
app.use("/api/public/webhooks/biteship", express.raw({ type: () => true, limit: "100kb" }));
app.use(express.json());

// Foto toko dan produk yang diunggah pedagang; tipe isi dikunci agar tidak dieksekusi browser sebagai halaman
app.use("/uploads", express.static(FOLDER_UNGGAHAN, { maxAge: "7d", setHeaders: (res) => res.setHeader("X-Content-Type-Options", "nosniff") }));

app.use(systemRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/buyer", buyerRoutes);
app.use("/api/geo", geoRoutes);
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

app.listen(PORT, () => {
  logger.info({ port: PORT }, "Server Express berjalan");
  // Tiap 60 detik: status sesi Midtrans yang masih menunggu ditanyakan, dan pesanan yang lewat batas bayar dibatalkan
  mulaiPenyapuPembayaran();
});