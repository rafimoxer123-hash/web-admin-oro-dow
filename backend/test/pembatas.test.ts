import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import { idAkunDariBearer } from "../src/middleware/auth";
import { BATAS_GLOBAL_AKUN, BATAS_GLOBAL_IP, batasGlobal, batasHalamanSelesai, batasStatusPembeli, jalurTanpaLogin, tanpaBatasGlobal } from "../src/middleware/pembatas";

// Pembatas jumlah permintaan: jalur yang dikecualikan dari pembatas global, kunci per akun (token sah di endpoint yang
// memakai login) atau per IP (termasuk endpoint tanpa login walau membawa token), dan perilaku 429 lewat server HTTP lokal
// (express-rate-limit sungguhan, penyimpanan memori). Pembatas hanya aktif bila NODE_ENV=production.

const RAHASIA = "rahasia-uji-pembatas";
process.env.JWT_SECRET = RAHASIA;
const token = (id: number, opsi: { rahasia?: string; kedaluwarsa?: boolean } = {}) =>
  jwt.sign({ id, role: "pembeli", authVersion: 0, ...(opsi.kedaluwarsa ? { exp: Math.floor(Date.now() / 1000) - 60 } : {}) }, opsi.rahasia ?? RAHASIA);

test("jalur yang tidak dihitung pembatas global (relatif terhadap /api, tidak peka huruf besar-kecil)", () => {
  const dikecualikan: [string, string][] = [
    ["GET", "/geo/reverse"],
    ["GET", "/GEO/autocomplete"],
    ["POST", "/geo"],
    ["POST", "/public/payments/midtrans/notification"],
    ["POST", "/Public/Payments/Midtrans/Notification/"],
  ];
  const dihitung: [string, string][] = [
    ["GET", "/public/payments/midtrans/notification"],
    ["POST", "/public/payments/midtrans/notification/lain"],
    ["GET", "/public/payments/midtrans/finish"],
    ["GET", `/public/payments/midtrans/finish/ORD-1001-mj4k2x1a/${"a".repeat(32)}`],
    // Detail pesanan dan cek status bayar pembeli: dihitung per akun (token sah) atau per IP (token tidak sah)
    ["GET", "/buyer/orders/ORD-1001"],
    ["POST", "/buyer/orders/ORD-1001/payment/midtrans/sync"],
    ["GET", "/buyer/orders"],
    ["POST", "/buyer/orders"],
    ["POST", "/buyer/orders/ORD-1001/cancel"],
    ["POST", "/buyer/orders/ORD-1001/payment/midtrans"],
    ["GET", "/buyer/me"],
    ["POST", "/buyer/login"],
    ["GET", "/geografi"],
    ["GET", "/orders/ORD-1001"],
    ["GET", "/api/geo/reverse"],
  ];
  for (const [metode, jalur] of dikecualikan) assert.equal(tanpaBatasGlobal(metode, jalur), true, `${metode} ${jalur}`);
  for (const [metode, jalur] of dihitung) assert.equal(tanpaBatasGlobal(metode, jalur), false, `${metode} ${jalur}`);
});

test("endpoint tanpa login selalu dihitung per IP (relatif terhadap /api, tidak peka huruf besar-kecil)", () => {
  const tanpaLogin = [
    "/auth/login",
    "/AUTH/Register/",
    ...["register", "login", "google", "verify", "resend", "forgot", "reset"].map((j) => `/buyer/${j}`),
    "/Buyer/Login/",
    "/public",
    "/public/stores",
    "/public/stores/3/products",
    `/public/payments/midtrans/finish/ORD-1001-mj4k2x1a/${"a".repeat(32)}`,
    "/health",
  ];
  const pakaiLogin = [
    "/auth/logout",
    "/buyer/logout",
    "/buyer/me",
    "/buyer/orders",
    "/buyer/orders/ORD-1001",
    "/buyer/orders/ORD-1001/payment/midtrans/sync",
    "/buyer/login/lain",
    "/buyer/loginx",
    "/orders",
    "/store",
    "/users",
    "/publik",
    "/publicx/stores",
    "/healthz",
    "/api/buyer/login",
  ];
  for (const jalur of tanpaLogin) assert.equal(jalurTanpaLogin(jalur), true, jalur);
  for (const jalur of pakaiLogin) assert.equal(jalurTanpaLogin(jalur), false, jalur);
});

test("id akun untuk kunci pembatas: hanya dari token Bearer yang tanda tangan dan klaimnya sah", () => {
  assert.equal(idAkunDariBearer(`Bearer ${token(7)}`), 7);
  assert.equal(idAkunDariBearer(undefined), null);
  assert.equal(idAkunDariBearer(""), null);
  assert.equal(idAkunDariBearer("Bearer "), null);
  assert.equal(idAkunDariBearer(`Basic ${token(7)}`), null);
  assert.equal(idAkunDariBearer(`bearer ${token(7)}`), null);
  assert.equal(idAkunDariBearer(`Bearer ${token(7, { rahasia: "rahasia-lain" })}`), null);
  assert.equal(idAkunDariBearer(`Bearer ${token(7, { kedaluwarsa: true })}`), null);
  for (const klaim of [{ id: "7", role: "pembeli" }, { id: 0, role: "pembeli" }, { id: -3, role: "pembeli" }, { id: 7 }, { id: 7, role: "pembeli", authVersion: -1 }]) {
    assert.equal(idAkunDariBearer(`Bearer ${jwt.sign(klaim, RAHASIA)}`), null, JSON.stringify(klaim));
  }
});

// ---------- Lewat HTTP ----------

const envAwal = process.env.NODE_ENV;
let server: Server;
let alamat = "";
/** Permintaan tanpa token sah yang sudah dihitung pembatas global (production) untuk alamat 127.0.0.1 */
let dihitungIp = 0;

before(async () => {
  const app = express();
  // Pengganti requireAuthPembeli (tanpa database): pembeli dari token Bearer yang sah
  const pembeli: express.RequestHandler = (req, _res, next) => {
    const id = idAkunDariBearer(req.headers.authorization);
    if (id) req.user = { id, role: "pembeli", tokoId: null };
    next();
  };
  const ok: express.RequestHandler = (_req, res) => {
    res.json({ status: "success" });
  };
  app.use("/api", batasGlobal);
  app.get("/api/buyer/orders", pembeli, ok);
  app.get("/api/buyer/orders/:kode", pembeli, batasStatusPembeli, ok);
  app.post("/api/buyer/orders/:kode/payment/midtrans/sync", pembeli, batasStatusPembeli, ok);
  app.post("/api/public/payments/midtrans/notification", ok);
  app.get("/api/public/payments/midtrans/finish", batasHalamanSelesai, ok);
  app.get("/api/public/payments/midtrans/finish/:orderId/:tanda", batasHalamanSelesai, ok);
  // Endpoint tanpa login (pengganti controller aslinya)
  app.post("/api/buyer/login", ok);
  app.post("/api/auth/register", ok);
  app.get("/api/public/stores", ok);
  await new Promise<void>((selesai) => {
    server = app.listen(0, "127.0.0.1", () => selesai());
  });
  // Soket keep-alive yang menganggur tidak ditutup server di tengah uji (bawaan 5 detik): saat semua berkas uji berjalan
  // bersamaan dan CPU sibuk, fetch (undici) bisa memakai ulang soket yang baru saja ditutup lalu gagal ECONNRESET
  server.keepAliveTimeout = 60_000;
  server.headersTimeout = 61_000;
  alamat = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (envAwal === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = envAwal;
  server.closeAllConnections();
  await new Promise<void>((selesai) => server.close(() => selesai()));
});

type Balasan = { status: number; body: Record<string, unknown>; policy: string | null };

async function kirim(metode: "GET" | "POST", jalur: string, bearer?: string): Promise<Balasan> {
  const res = await fetch(alamat + jalur, { method: metode, headers: bearer ? { authorization: `Bearer ${bearer}` } : {} });
  return { status: res.status, body: (await res.json()) as Record<string, unknown>, policy: res.headers.get("ratelimit-policy") };
}

const SINKRON = "/api/buyer/orders/ORD-1001/payment/midtrans/sync";
const DETAIL = "/api/buyer/orders/ORD-1001";
const DAFTAR = "/api/buyer/orders";
const SELESAI = `/api/public/payments/midtrans/finish/ORD-1001-mj4k2x1a/${"a".repeat(32)}`;
const PESAN_UMUM = "Terlalu banyak permintaan. Silakan coba lagi beberapa saat.";
const PESAN_STATUS = "Terlalu sering memeriksa status pesanan. Tunggu sebentar, lalu coba lagi.";

function periksa429(r: { status: number; body: Record<string, unknown> }, pesan: string) {
  assert.equal(r.status, 429);
  assert.equal(r.body.status, "error");
  assert.equal(r.body.code, "RATE_LIMITED");
  assert.equal(r.body.message, pesan);
}

/** Kirim `jumlah` permintaan (bergelombang 100 sekaligus); @returns banyaknya yang lolos (200) dan balasan 429 pertama. */
async function banjiri(jumlah: number, kirimSatu: () => Promise<Balasan>): Promise<{ lolos: number; ditolak: Balasan | null }> {
  let lolos = 0;
  let ditolak: Balasan | null = null;
  for (let sisa = jumlah; sisa > 0; sisa -= 100) {
    for (const r of await Promise.all(Array.from({ length: Math.min(100, sisa) }, kirimSatu))) {
      if (r.status === 200) lolos++;
      else ditolak ??= r;
    }
  }
  return { lolos, ditolak };
}

test("di luar production tidak ada yang dibatasi", async () => {
  process.env.NODE_ENV = "development";
  for (let i = 0; i < 45; i++) assert.equal((await kirim(i % 2 ? "GET" : "POST", i % 2 ? DETAIL : SINKRON, token(1))).status, 200);
  for (let i = 0; i < 35; i++) assert.equal((await kirim("GET", SELESAI)).status, 200);
  for (let i = 0; i < 105; i++) assert.equal((await kirim("GET", DAFTAR)).status, 200);
});

test("production: detail pesanan dan cek status bayar dibatasi 40 per menit per akun pembeli (gabungan)", async () => {
  process.env.NODE_ENV = "production";
  for (let i = 0; i < 25; i++) assert.equal((await kirim("GET", DETAIL, token(7))).status, 200, `detail ${i + 1}`);
  for (let i = 0; i < 15; i++) assert.equal((await kirim("POST", SINKRON, token(7))).status, 200, `sinkron ${i + 1}`);
  const ditolak = await kirim("POST", SINKRON, token(7));
  periksa429(ditolak, PESAN_STATUS);
  assert.match(ditolak.policy ?? "", /q=40; w=60/);
  periksa429(await kirim("GET", DETAIL, token(7)), PESAN_STATUS);
  // Pembeli lain dari alamat IP yang sama (mis. di balik NAT) tidak ikut tertahan
  assert.equal((await kirim("GET", DETAIL, token(8))).status, 200);
  assert.equal((await kirim("POST", SINKRON, token(8))).status, 200);
});

test("production: halaman selesai dibatasi 30 per menit per IP (dan tetap dihitung pembatas global)", async () => {
  process.env.NODE_ENV = "production";
  for (let i = 0; i < 30; i++) {
    const r = await kirim("GET", i % 3 ? SELESAI : "/api/public/payments/midtrans/finish");
    dihitungIp++;
    assert.equal(r.status, 200, `halaman selesai ${i + 1}`);
  }
  const ditolak = await kirim("GET", SELESAI);
  dihitungIp++;
  periksa429(ditolak, PESAN_UMUM);
  assert.match(ditolak.policy ?? "", /q=30; w=60/);
});

test("production: tanpa token sah 100 per 15 menit per IP; token sah punya jatah per akun kecuali di endpoint tanpa login; webhook Midtrans tidak dihitung", async () => {
  process.env.NODE_ENV = "production";
  const { lolos, ditolak } = await banjiri(110, () => kirim("GET", DAFTAR));
  assert.ok(ditolak, "pembatas global tidak pernah menolak");
  periksa429(ditolak, PESAN_UMUM);
  assert.match(ditolak.policy ?? "", new RegExp(`q=${BATAS_GLOBAL_IP}; w=900`));
  assert.equal(dihitungIp + lolos, BATAS_GLOBAL_IP);

  // Webhook Midtrans tetap berjalan
  assert.equal((await kirim("POST", "/api/public/payments/midtrans/notification")).status, 200);
  // Akun dengan token sah dihitung terpisah dari jatah IP-nya
  const akun = await kirim("GET", DAFTAR, token(9));
  assert.equal(akun.status, 200);
  assert.match(akun.policy ?? "", new RegExp(`q=${BATAS_GLOBAL_AKUN}; w=900`));
  assert.equal((await kirim("GET", DETAIL, token(9))).status, 200);
  assert.equal((await kirim("POST", SINKRON, token(9))).status, 200);
  // Token yang tidak sah (tanda tangan lain, kedaluwarsa) dihitung per IP, termasuk di jalur status pesanan pembeli
  periksa429(await kirim("GET", DETAIL, token(9, { rahasia: "rahasia-lain" })), PESAN_UMUM);
  periksa429(await kirim("POST", SINKRON, token(9, { kedaluwarsa: true })), PESAN_UMUM);
  periksa429(await kirim("GET", DETAIL), PESAN_UMUM);
  periksa429(await kirim("GET", "/api/public/payments/midtrans/finish"), PESAN_UMUM);
  // Endpoint tanpa login tetap dihitung per IP walau membawa token sah: token akun mana pun tidak membuka jatah baru
  // untuk menebak sandi, mendaftar, atau membaca data publik
  for (const [metode, jalur] of [["POST", "/api/buyer/login"], ["POST", "/api/auth/register"], ["GET", "/api/public/stores"]] as const) {
    const r = await kirim(metode, jalur, token(9));
    periksa429(r, PESAN_UMUM);
    assert.match(r.policy ?? "", new RegExp(`q=${BATAS_GLOBAL_IP}; w=900`), `${metode} ${jalur}`);
  }
  // Token yang sama masih berlaku di endpoint yang memakai login
  assert.equal((await kirim("GET", DAFTAR, token(9))).status, 200);
});

test("production: jatah global per akun 1500 per 15 menit; akun lain tidak ikut tertahan", async () => {
  process.env.NODE_ENV = "production";
  const { lolos, ditolak } = await banjiri(BATAS_GLOBAL_AKUN + 20, () => kirim("GET", DAFTAR, token(21)));
  assert.equal(lolos, BATAS_GLOBAL_AKUN);
  assert.ok(ditolak);
  periksa429(ditolak, PESAN_UMUM);
  assert.equal((await kirim("GET", DAFTAR, token(22))).status, 200);
});
