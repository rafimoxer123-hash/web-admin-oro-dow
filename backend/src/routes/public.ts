import { Router } from "express";
import { daftarToko, detailToko, menuToko } from "../controllers/publicController";
import { chatAiPublik, pencarianAiPublik, rekomendasiAiPublik } from "../controllers/publicAiController";
import { webhookBiteship } from "../controllers/kurirController";
import { halamanSelesaiLama, halamanSelesaiMidtrans, notifikasiMidtrans } from "../controllers/paymentController";
import { ulasanPublik } from "../controllers/ulasanController";
import { infoPasar, kunciMapsBrowser } from "../config";
import { batasHalamanSelesai } from "../middleware/pembatas";
import { clientIdGoogle } from "../services/google";
import rateLimit from "express-rate-limit";

const batasChatAi = rateLimit({
  windowMs: 60_000,
  limit: 20,
  skip: () => process.env.NODE_ENV !== "production",
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { status: "error", message: "Terlalu banyak pertanyaan. Coba lagi sebentar." },
});

// Tanpa login: untuk pembeli (aplikasi mobile)
const router = Router();

// Konfigurasi login untuk aplikasi mobile. Client ID Google bukan rahasia (ikut
// terkirim ke browser oleh Google Identity Services); yang pertama di GOOGLE_CLIENT_ID
// harus client jenis "Web application" karena dipakai web dan sebagai serverClientId Android.
router.get("/auth-config", (_req, res) => {
  res.json({ status: "success", data: { googleClientId: clientIdGoogle()[0] ?? null } });
});

// Konfigurasi peta untuk aplikasi mobile: kunci Maps JavaScript API (khusus web, dibatasi
// HTTP referrer) dan lokasi pasar. mapsBrowserKey null bila belum diatur atau bila sama dengan
// kunci server (lihat kunciMapsBrowser); kunci server Places/Geocoding tidak pernah dikirim.
router.get("/maps-config", (_req, res) => {
  res.json({ status: "success", data: { mapsBrowserKey: kunciMapsBrowser(), market: infoPasar() } });
});

router.get("/stores", daftarToko);
router.get("/stores/:id", detailToko);
router.get("/stores/:id/products", menuToko);
router.get("/stores/:id/reviews", ulasanPublik);
router.post("/ai/recommend", rekomendasiAiPublik);
router.post("/ai/search", pencarianAiPublik);
router.post("/ai/chat", batasChatAi, chatAiPublik);
// Webhook Midtrans (diamankan signature_key; tidak dihitung pembatas global) dan halaman tujuan redirect Snap setelah
// pembeli selesai membayar: alamat bertanda per percobaan bayar, dan alamat lama tanpa tanda (halaman umum). Halaman
// selesai dibatasi 30 permintaan per menit per IP di production.
router.post("/payments/midtrans/notification", notifikasiMidtrans);
router.get("/payments/midtrans/finish", batasHalamanSelesai, halamanSelesaiLama);
router.get("/payments/midtrans/finish/:orderId/:tanda", batasHalamanSelesai, halamanSelesaiMidtrans);
// Status kurir dari Biteship; isi dibaca mentah oleh express.raw di index.ts (ping pendaftaran tidak berisi apa pun)
router.post("/webhooks/biteship", webhookBiteship);

export default router;
