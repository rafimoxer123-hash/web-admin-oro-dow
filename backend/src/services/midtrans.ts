import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { logger } from "./logger";

// Klien Midtrans: Snap (redirect_url) dan Core API (charge, status, cancel, expire) lewat fetch bawaan Node
// dengan batas waktu 10 detik. Server key hanya dipakai di header Authorization: tidak pernah ikut ke log,
// objek galat, maupun balasan ke klien. Dokumentasi: https://docs.midtrans.com

const BATAS_WAKTU_MS = 10_000;

/** Nilai env tanpa spasi dan tanda kutip pembungkus; null bila kosong. */
const teksEnv = (nama: string): string | null =>
  (process.env[nama] ?? "").trim().replace(/^["']|["']$/g, "").trim() || null;

export interface KonfigurasiMidtrans {
  serverKey: string;
  isProduction: boolean;
  /** https://app.sandbox.midtrans.com/snap/v1 atau https://app.midtrans.com/snap/v1 */
  snapBase: string;
  /** https://api.sandbox.midtrans.com atau https://api.midtrans.com */
  coreBase: string;
  /** MIDTRANS_NOTIFICATION_URL: dikirim sebagai header X-Override-Notification */
  notificationUrl?: string;
}

let sudahPeringatanKunci = false;
let sudahPeringatanUrl = false;

/** Konfigurasi dari env; null bila MIDTRANS_SERVER_KEY kosong (pembayaran online nonaktif). */
export function konfigurasiMidtrans(): KonfigurasiMidtrans | null {
  const serverKey = teksEnv("MIDTRANS_SERVER_KEY");
  if (!serverKey) return null;
  const isProduction = teksEnv("MIDTRANS_IS_PRODUCTION")?.toLowerCase() === "true";

  if (serverKey.startsWith("SB-") === isProduction && !sudahPeringatanKunci) {
    sudahPeringatanKunci = true;
    logger.warn(
      { isProduction },
      isProduction
        ? "MIDTRANS_IS_PRODUCTION=true tetapi MIDTRANS_SERVER_KEY berawalan SB- (kunci sandbox); periksa environment Midtrans"
        : "MIDTRANS_IS_PRODUCTION bukan true tetapi MIDTRANS_SERVER_KEY tidak berawalan SB- (kunci sandbox); periksa environment Midtrans",
    );
  }

  let notificationUrl = teksEnv("MIDTRANS_NOTIFICATION_URL") ?? undefined;
  if (notificationUrl && !/^https?:\/\/[^\s,]+$/i.test(notificationUrl)) {
    if (!sudahPeringatanUrl) {
      sudahPeringatanUrl = true;
      logger.warn("MIDTRANS_NOTIFICATION_URL bukan URL http(s) yang valid; diabaikan");
    }
    notificationUrl = undefined;
  }

  return {
    serverKey,
    isProduction,
    snapBase: isProduction ? "https://app.midtrans.com/snap/v1" : "https://app.sandbox.midtrans.com/snap/v1",
    coreBase: isProduction ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com",
    ...(notificationUrl ? { notificationUrl } : {}),
  };
}

export type JenisGalatMidtrans =
  | "belum_diatur"
  | "batas_waktu"
  | "jaringan"
  | "ditolak"
  | "akses_ditolak"
  | "balasan_tidak_valid";

export class GalatMidtrans extends Error {
  constructor(
    message: string,
    public readonly httpStatus: number | null,
    public readonly pesan: string[] = [],
    public readonly jenis: JenisGalatMidtrans = "ditolak",
  ) {
    super(message);
    this.name = "GalatMidtrans";
  }
}

function wajibKonfigurasi(): KonfigurasiMidtrans {
  const k = konfigurasiMidtrans();
  if (!k) throw new GalatMidtrans("MIDTRANS_SERVER_KEY belum diatur.", null, [], "belum_diatur");
  return k;
}

interface BalasanMidtrans {
  http: number;
  data: Record<string, unknown> | null;
}

async function panggilMidtrans(
  k: KonfigurasiMidtrans,
  url: string,
  method: "GET" | "POST",
  body?: unknown,
  header: Record<string, string> = {},
): Promise<BalasanMidtrans> {
  try {
    const res = await fetch(url, {
      method,
      headers: {
        Accept: "application/json",
        Authorization: `Basic ${Buffer.from(`${k.serverKey}:`).toString("base64")}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...header,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(BATAS_WAKTU_MS),
    });
    const teks = await res.text();
    let data: Record<string, unknown> | null = null;
    try {
      const json = JSON.parse(teks) as unknown;
      if (json && typeof json === "object" && !Array.isArray(json)) data = json as Record<string, unknown>;
    } catch {
      // bukan JSON: pemanggil memperlakukannya sebagai balasan yang tidak valid
    }
    return { http: res.status, data };
  } catch (error) {
    const nama = (error as { name?: unknown }).name;
    if (nama === "TimeoutError" || nama === "AbortError") {
      throw new GalatMidtrans("Midtrans tidak merespons dalam 10 detik.", null, [], "batas_waktu");
    }
    const sebab = (error as { cause?: { code?: unknown } }).cause?.code;
    throw new GalatMidtrans("Gagal menghubungi Midtrans.", null, typeof sebab === "string" ? [sebab] : [], "jaringan");
  }
}

function kodeIsi(data: Record<string, unknown> | null): string | null {
  const kode = data?.status_code;
  return typeof kode === "string" ? kode.trim() : typeof kode === "number" ? String(kode) : null;
}

function pesanGalat(data: Record<string, unknown> | null, kunci: string): string[] {
  const daftar: unknown[] = [
    ...(Array.isArray(data?.error_messages) ? data.error_messages : []),
    data?.status_message,
    data?.error,
  ];
  return daftar
    .filter((p): p is string => typeof p === "string" && p.trim() !== "")
    .map((p) => p.split(kunci).join("[REDACTED]").slice(0, 300))
    .slice(0, 5);
}

function galatDari(ringkas: string, b: BalasanMidtrans, k: KonfigurasiMidtrans): GalatMidtrans {
  const sukses = b.http >= 200 && b.http < 300;
  return new GalatMidtrans(
    ringkas,
    b.http,
    pesanGalat(b.data, k.serverKey),
    sukses && !kodeIsi(b.data) ? "balasan_tidak_valid" : "ditolak",
  );
}

/** POST {snapBase}/transactions: membuat sesi Snap. Melempar GalatMidtrans bila ditolak atau tidak terjangkau. */
export async function buatTransaksiSnap(body: Record<string, unknown>): Promise<{ token: string; redirect_url: string }> {
  const k = wajibKonfigurasi();
  const header: Record<string, string> = k.notificationUrl ? { "X-Override-Notification": k.notificationUrl } : {};
  const b = await panggilMidtrans(k, `${k.snapBase}/transactions`, "POST", body, header);
  const token = b.data?.token;
  const url = b.data?.redirect_url;
  if (b.http >= 200 && b.http < 300 && typeof token === "string" && token && typeof url === "string" && /^https:\/\//.test(url)) {
    return { token, redirect_url: url };
  }
  throw galatDari(b.http === 401 ? "Midtrans menolak server key (401)." : "Midtrans menolak pembuatan sesi pembayaran.", b, k);
}

/** Hasil pembuatan transaksi Core API (POST /v2/charge) untuk ditampilkan langsung di UI Flutter. */
export interface HasilChargeCore {
  order_id: string;
  transaction_id?: string;
  transaction_status: string;
  payment_type: string;
  gross_amount?: string;
  expiry_time?: string;
  /** String QRIS mentah untuk dirender dengan qr_flutter (aman dari CORS web). */
  qr_string?: string;
  /** URL gambar QR dari Midtrans (juga dipakai untuk tes di Midtrans Sandbox Simulator). */
  qr_url?: string;
  /** Deeplink untuk membuka aplikasi GoPay di HP. */
  deeplink_url?: string;
  /** Nama bank & nomor VA untuk BCA / BRI. */
  bank?: string;
  va_number?: string;
  /** Kode perusahaan & kode bayar khusus Mandiri Bill (echannel). */
  biller_code?: string;
  bill_key?: string;
}

/**
 * Menyusun payload metode pembayaran khusus Midtrans Core API (/v2/charge).
 * Mengembalikan undefined untuk COD atau metode yang tidak dikenal.
 */
export function payloadMetodeCore(metode: string, kodePesanan: string): Record<string, unknown> | undefined {
  switch (metode) {
    case "QRIS":
      return { payment_type: "qris", qris: { acquirer: "gopay" } };
    case "GoPay":
    case "GoPay Auto-deduct":
      return { payment_type: "gopay" };
    case "BCA VA":
      return { payment_type: "bank_transfer", bank_transfer: { bank: "bca" } };
    case "BRI VA":
      return { payment_type: "bank_transfer", bank_transfer: { bank: "bri" } };
    case "Mandiri VA":
      return {
        payment_type: "echannel",
        echannel: { bill_info1: "Pembayaran:", bill_info2: kodePesanan.slice(0, 30) },
      };
    default:
      return undefined;
  }
}

/** POST {coreBase}/v2/charge: membuat transaksi Core API (QRIS / GoPay / VA) tanpa halaman redirect Snap. */
export async function buatTransaksiCore(body: Record<string, unknown>): Promise<HasilChargeCore> {
  const k = wajibKonfigurasi();
  const header: Record<string, string> = k.notificationUrl ? { "X-Override-Notification": k.notificationUrl } : {};
  const b = await panggilMidtrans(k, `${k.coreBase}/v2/charge`, "POST", body, header);
  const kode = kodeIsi(b.data);
  const orderId = typeof b.data?.order_id === "string" ? b.data.order_id : null;
  const status = typeof b.data?.transaction_status === "string" ? b.data.transaction_status : null;
  const paymentType = typeof b.data?.payment_type === "string" ? b.data.payment_type : null;

  if (b.http >= 200 && b.http < 300 && b.data && kode && /^2\d\d$/.test(kode) && orderId && status && paymentType) {
    const actions = Array.isArray(b.data.actions) ? (b.data.actions as Record<string, unknown>[]) : [];
    const cariAction = (nama: string): string | undefined => {
      const ketemu = actions.find((a) => a?.name === nama && typeof a.url === "string");
      return typeof ketemu?.url === "string" ? ketemu.url : undefined;
    };

    const vaNumbers = Array.isArray(b.data.va_numbers) ? (b.data.va_numbers as Record<string, unknown>[]) : [];
    const vaPertama = vaNumbers[0];
    const teks = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);

    return {
      order_id: orderId,
      transaction_id: teks(b.data.transaction_id),
      transaction_status: status,
      payment_type: paymentType,
      gross_amount: teks(b.data.gross_amount),
      expiry_time: teks(b.data.expiry_time),
      qr_string: teks(b.data.qr_string),
      qr_url: cariAction("generate-qr-code") ?? cariAction("generate-qr-code-v2"),
      deeplink_url: cariAction("deeplink-redirect"),
      bank: teks(vaPertama?.bank)?.toUpperCase(),
      va_number: teks(vaPertama?.va_number),
      biller_code: teks(b.data.biller_code),
      bill_key: teks(b.data.bill_key),
    };
  }

  throw galatDari(b.http === 401 ? "Midtrans menolak server key (401)." : "Midtrans menolak pembuatan transaksi Core API.", b, k);
}

/** Bagian status transaksi Midtrans (GET /v2/{order_id}/status) yang dipakai sistem; semua nilai teks apa adanya. */
export interface StatusMidtrans {
  order_id: string;
  transaction_status: string;
  fraud_status?: string;
  status_code?: string;
  gross_amount?: string;
  payment_type?: string;
  transaction_id?: string;
  transaction_time?: string;
  settlement_time?: string;
}

function bacaStatus(data: Record<string, unknown>, orderId: string): StatusMidtrans {
  const teks = (v: unknown, maks: number): string | undefined => {
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
    return typeof v === "string" && v.trim() ? v.trim().slice(0, maks) : undefined;
  };
  return {
    order_id: teks(data.order_id, 100) ?? orderId,
    transaction_status: teks(data.transaction_status, 40) ?? "",
    fraud_status: teks(data.fraud_status, 40),
    status_code: kodeIsi(data) ?? undefined,
    gross_amount: teks(data.gross_amount, 30),
    payment_type: teks(data.payment_type, 40),
    transaction_id: teks(data.transaction_id, 64),
    transaction_time: teks(data.transaction_time, 30),
    settlement_time: teks(data.settlement_time, 30),
  };
}

export async function statusTransaksi(orderId: string): Promise<StatusMidtrans | null> {
  const k = wajibKonfigurasi();
  const b = await panggilMidtrans(k, `${k.coreBase}/v2/${encodeURIComponent(orderId)}/status`, "GET");
  if (b.http === 404 || kodeIsi(b.data) === "404") return null;
  const status = b.data?.transaction_status;
  if (b.http >= 200 && b.http < 300 && b.data && typeof status === "string" && status.trim()) return bacaStatus(b.data, orderId);
  throw galatDari("Gagal menanyakan status transaksi ke Midtrans.", b, k);
}

async function ubahTransaksi(orderId: string, aksi: "cancel" | "expire"): Promise<boolean> {
  const k = wajibKonfigurasi();
  const b = await panggilMidtrans(k, `${k.coreBase}/v2/${encodeURIComponent(orderId)}/${aksi}`, "POST");
  const kode = kodeIsi(b.data);
  if (b.http === 404 || b.http === 412 || kode === "404" || kode === "412") return false;
  if (b.http >= 200 && b.http < 300 && (kode === null || /^2\d\d$/.test(kode) || kode === "407")) return true;
  const ringkas = aksi === "cancel" ? "Midtrans menolak pembatalan transaksi." : "Midtrans menolak pengakhiran transaksi.";
  if (b.http === 403) {
    throw new GalatMidtrans(
      `${ringkas} Akses ${aksi} tidak diizinkan untuk akun ini (403).`,
      403,
      pesanGalat(b.data, k.serverKey),
      "akses_ditolak",
    );
  }
  throw galatDari(ringkas, b, k);
}

export const batalkanTransaksi = (orderId: string) => ubahTransaksi(orderId, "cancel");
export const kedaluwarsakanTransaksi = (orderId: string) => ubahTransaksi(orderId, "expire");

export async function batalkanSesiSnap(token: string): Promise<boolean> {
  const k = wajibKonfigurasi();
  const b = await panggilMidtrans(
    k,
    `${k.snapBase}/transactions/${encodeURIComponent(token)}/cancel`,
    "POST",
    undefined,
    { "Content-Type": "application/json" },
  );
  if (b.http >= 200 && b.http < 300 && typeof b.data?.canceled_at === "string") return true;
  const pesan = pesanGalat(b.data, k.serverKey).join(" ").toLowerCase();
  if (pesan.includes("already canceled") || pesan.includes("already cancelled")) return true;
  if (pesan.includes("token not found") || pesan.includes("on progress") || pesan.includes("in progress")) return false;
  throw galatDari("Midtrans menolak penutupan halaman pembayaran.", b, k);
}

// ---------- Fungsi murni ----------

export type HasilMidtrans = "berhasil" | "menunggu" | "gagal" | "kedaluwarsa" | "dikembalikan";

export function petakanStatusMidtrans(transactionStatus: string | null | undefined, fraudStatus?: string | null): HasilMidtrans {
  const status = (transactionStatus ?? "").trim().toLowerCase();
  const fraud = (fraudStatus ?? "").trim().toLowerCase();
  switch (status) {
    case "settlement":
      return "berhasil";
    case "capture":
      if (!fraud || fraud === "accept") return "berhasil";
      return fraud === "challenge" ? "menunggu" : "gagal";
    case "deny":
    case "cancel":
    case "failure":
      return "gagal";
    case "expire":
      return "kedaluwarsa";
    case "refund":
    case "partial_refund":
    case "chargeback":
    case "partial_chargeback":
      return "dikembalikan";
    default:
      return "menunggu";
  }
}

const PEMBAYARAN_SNAP = new Map<string, readonly string[]>([
  ["QRIS", ["other_qris"]],
  ["GoPay", ["gopay"]],
  ["GoPay Auto-deduct", ["gopay"]],
  ["BCA VA", ["bca_va"]],
  ["Mandiri VA", ["echannel"]],
  ["BRI VA", ["bri_va"]],
]);

export function metodeMidtrans(metode: string): string[] | undefined {
  const daftar = PEMBAYARAN_SNAP.get(metode);
  return daftar ? [...daftar] : undefined;
}

export function idPercobaanBaru(kode: string, sekarang: Date | number = Date.now()): string {
  const ms = typeof sekarang === "number" ? sekarang : sekarang.getTime();
  const id = `${kode}-${ms.toString(36)}`;
  if (id.length > 50) throw new Error("order_id Midtrans lebih dari 50 karakter");
  return id;
}

const POLA_PERCOBAAN = /^([A-Za-z0-9-]{1,30})-([0-9a-z]{8,9})$/;

export function kodeDariIdPercobaan(orderId: string): string {
  return POLA_PERCOBAAN.exec(orderId)?.[1] ?? orderId;
}

const WAKTU_ID_MIN = Date.UTC(2020, 0, 1);

export function waktuDariIdPercobaan(orderId: string, sekarang: number = Date.now()): number | null {
  const akhiran = POLA_PERCOBAAN.exec(orderId)?.[2];
  if (!akhiran) return null;
  const ms = Number.parseInt(akhiran, 36);
  return Number.isSafeInteger(ms) && ms >= WAKTU_ID_MIN && ms <= sekarang + 86_400_000 ? ms : null;
}

export function orderIdMilikPesanan(orderId: string, kode: string, referensi: string | null): boolean {
  return orderId === referensi || orderId === kode || kodeDariIdPercobaan(orderId) === kode;
}

export function tokenDariRedirectUrl(url: string | null | undefined): string | null {
  return (url && /\/redirection\/([A-Za-z0-9-]{8,100})\/?$/.exec(url)?.[1]) || null;
}

export interface ItemMidtrans {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

const potongNama = (nama: string) => nama.trim().slice(0, 50) || "Item";

export function susunItemMidtrans(
  items: { produkId: number | null; nama: string; harga: number; qty: number }[],
  ongkir: number,
  jumlah: number,
  kode: string,
): ItemMidtrans[] {
  const baris: ItemMidtrans[] = items.map((it, i) => ({
    id: it.produkId !== null ? `P${it.produkId}` : `ITEM-${i + 1}`,
    name: potongNama(it.nama),
    price: it.harga,
    quantity: it.qty,
  }));
  if (ongkir > 0) baris.push({ id: "ONGKIR", name: "Ongkos kirim", price: ongkir, quantity: 1 });
  const wajar =
    baris.length > 0 &&
    baris.every((b) => Number.isSafeInteger(b.price) && b.price > 0 && Number.isSafeInteger(b.quantity) && b.quantity > 0);
  const total = baris.reduce((s, b) => s + b.price * b.quantity, 0);
  if (!wajar || total !== jumlah) return [{ id: "PESANAN", name: potongNama(`Pesanan ${kode}`), price: jumlah, quantity: 1 }];
  return baris;
}

const WIB_MS = 7 * 60 * 60 * 1000;
const dua = (n: number) => String(n).padStart(2, "0");

export function waktuMidtrans(waktu: Date): string {
  const t = new Date(waktu.getTime() + WIB_MS);
  return `${t.getUTCFullYear()}-${dua(t.getUTCMonth() + 1)}-${dua(t.getUTCDate())} ${dua(t.getUTCHours())}:${dua(t.getUTCMinutes())}:${dua(t.getUTCSeconds())} +0700`;
}

export function parseWaktuMidtrans(teks: unknown): Date | null {
  if (typeof teks !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(teks.trim());
  if (!m) return null;
  const waktu = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+07:00`);
  return !Number.isNaN(waktu.getTime()) && waktuMidtrans(waktu).startsWith(teks.trim()) ? waktu : null;
}

export function cocokSignature(orderId: string, statusCode: string, grossAmount: string, signature: string): boolean {
  const kandidat = [teksEnv("MIDTRANS_SIGNATURE_KEY"), teksEnv("MIDTRANS_SERVER_KEY")].filter((k): k is string => k !== null);
  if (kandidat.length === 0 || !/^[0-9a-f]{128}$/i.test(signature)) return false;
  const diterima = Buffer.from(signature.toLowerCase(), "utf8");
  let cocok = false;
  for (const kunci of kandidat) {
    const harapan = Buffer.from(createHash("sha512").update(orderId + statusCode + grossAmount + kunci).digest("hex"), "utf8");
    if (timingSafeEqual(harapan, diterima)) cocok = true;
  }
  return cocok;
}

export const PANJANG_TANDA_SELESAI = 32;

const hitungTandaSelesai = (kunci: string, orderId: string) =>
  createHmac("sha256", kunci).update(`finish:${orderId}`).digest("base64url").slice(0, PANJANG_TANDA_SELESAI);

export function tandaHalamanSelesai(orderId: string): string {
  const kunci = teksEnv("MIDTRANS_SERVER_KEY");
  if (!kunci) throw new GalatMidtrans("MIDTRANS_SERVER_KEY belum diatur.", null, [], "belum_diatur");
  return hitungTandaSelesai(kunci, orderId);
}

export function cocokTandaHalamanSelesai(orderId: string, tanda: string): boolean {
  const kunci = teksEnv("MIDTRANS_SERVER_KEY");
  if (!kunci || typeof tanda !== "string") return false;
  const harapan = Buffer.from(hitungTandaSelesai(kunci, orderId), "utf8");
  const diterima = Buffer.from(tanda, "utf8");
  return diterima.length === harapan.length && timingSafeEqual(harapan, diterima);
}