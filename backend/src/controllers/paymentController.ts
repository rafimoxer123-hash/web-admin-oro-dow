import { randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { modeProduksi } from "../config";
import { PesananModel } from "../models/pesananModel";
import { logger } from "../services/logger";
import { cocokSignature, cocokTandaHalamanSelesai, GalatMidtrans } from "../services/midtrans";
import { mulaiPembayaran, mulaiPembayaranCore, pesananUntukOrderId, ringkasanHalamanSelesai, sinkronkanPembayaran, terapkanNotifikasi } from "../services/pembayaran";
import { basisPublikDari, GalatPembayaran, halamanSelesaiHtml, halamanUmumHtml, PESAN_BAYAR, type RingkasanHalamanSelesai } from "../services/pembayaranStatus";
import { validateKodePesanan } from "../validators";
import { fail, galatServer } from "./helpers";

/** Membalas galat alur pembayaran; GalatMidtrans hanya dicatat status dan pesannya (tanpa header maupun kunci). */
export function balasGalatPembayaran(res: Response, error: unknown) {
  if (error instanceof GalatPembayaran) return res.status(error.status).json(fail(error.message));
  if (error instanceof GalatMidtrans) {
    logger.warn({ httpStatus: error.httpStatus, jenis: error.jenis, pesanMidtrans: error.pesan }, "Permintaan ke Midtrans gagal");
    if (error.jenis === "belum_diatur") return res.status(503).json(fail(PESAN_BAYAR.belumDikonfigurasi));
    return res.status(502).json(fail(error.jenis === "batas_waktu" ? PESAN_BAYAR.midtransLambat : PESAN_BAYAR.midtransGagal));
  }
  return galatServer(res, error);
}

export function basisPublik(req: Request): string | null {
  return basisPublikDari({ host: req.get("host") ?? "", protokol: req.protocol, produksi: modeProduksi(), apiPublicUrl: process.env.API_PUBLIC_URL });
}

// POST /api/buyer/orders/:kode/payment/midtrans  → membuat sesi Snap baru (201) atau memakai ulang yang masih berlaku (200)
export async function buatPembayaranMidtrans(req: Request, res: Response) {
  const vKode = validateKodePesanan(req.params.kode);
  if (!vKode.ok) return res.status(400).json(fail(vKode.message));
  try {
    const sesi = await mulaiPembayaran(vKode.data, req.user!.id, basisPublik(req));
    const [pesanan] = await PesananModel.milikPembeli(req.user!.id, vKode.data);
    return res.status(sesi.baru ? 201 : 200).json({
      status: "success",
      data: { redirectUrl: sesi.redirectUrl, token: sesi.token, kedaluwarsaPada: sesi.kedaluwarsaPada, pesanan },
    });
  } catch (error) {
    return balasGalatPembayaran(res, error);
  }
}

// POST /api/buyer/orders/:kode/payment/midtrans/core  → membuat transaksi Core API (QRIS / GoPay / VA in-app)
export async function buatPembayaranMidtransCore(req: Request, res: Response) {
  const vKode = validateKodePesanan(req.params.kode);
  if (!vKode.ok) return res.status(400).json(fail(vKode.message));
  try {
    const sesi = await mulaiPembayaranCore(vKode.data, req.user!.id);
    const [pesanan] = await PesananModel.milikPembeli(req.user!.id, vKode.data);
    return res.status(sesi.baru ? 201 : 200).json({
      status: "success",
      data: {
        orderId: sesi.orderId,
        metode: sesi.metode,
        grossAmount: sesi.grossAmount,
        kedaluwarsaPada: sesi.kedaluwarsaPada,
        qrString: sesi.qrString,
        qrUrl: sesi.qrUrl,
        deeplinkUrl: sesi.deeplinkUrl,
        bank: sesi.bank,
        vaNumber: sesi.vaNumber,
        billerCode: sesi.billerCode,
        billKey: sesi.billKey,
        pesanan,
      },
    });
  } catch (error) {
    return balasGalatPembayaran(res, error);
  }
}

// POST /api/buyer/orders/:kode/payment/midtrans/sync  → tanya status ke Midtrans sekarang (paling cepat tiap 3 detik)
export async function sinkronPembayaranMidtrans(req: Request, res: Response) {
  const vKode = validateKodePesanan(req.params.kode);
  if (!vKode.ok) return res.status(400).json(fail(vKode.message));
  try {
    const id = await PesananModel.idMilikPembeli(vKode.data, req.user!.id);
    if (!id) return res.status(404).json(fail("Pesanan tidak ditemukan."));
    await sinkronkanPembayaran(id, { minJedaMs: 3_000 });
    const [pesanan] = await PesananModel.milikPembeli(req.user!.id, vKode.data);
    return res.json({ status: "success", data: pesanan });
  } catch (error) {
    return balasGalatPembayaran(res, error);
  }
}

const teks = (v: unknown) => (typeof v === "string" ? v.trim() : "");

// POST /api/public/payments/midtrans/notification  (webhook Midtrans, tanpa login; diamankan signature_key)
export async function notifikasiMidtrans(req: Request, res: Response) {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const orderId = teks(body.order_id);
  const statusCode = teks(body.status_code);
  const grossAmount = teks(body.gross_amount);
  const signature = teks(body.signature_key);
  if (!orderId || orderId.length > 100 || !statusCode || !grossAmount || !signature) {
    return res.status(400).json(fail("Isi notifikasi Midtrans tidak lengkap."));
  }
  if (!cocokSignature(orderId, statusCode, grossAmount, signature)) {
    logger.warn({ orderId }, "Notifikasi Midtrans ditolak: signature tidak valid");
    return res.status(403).json(fail("Signature notifikasi Midtrans tidak valid."));
  }

  try {
    const pesananId = await pesananUntukOrderId(orderId);
    if (!pesananId) return res.json({ status: "success", data: { diproses: false } });
    await terapkanNotifikasi(pesananId, orderId);
    return res.json({ status: "success", data: { diproses: true } });
  } catch (error) {
    if (error instanceof GalatMidtrans) {
      logger.warn({ orderId, httpStatus: error.httpStatus, jenis: error.jenis, pesanMidtrans: error.pesan }, "Gagal memproses notifikasi Midtrans; menunggu dikirim ulang");
      return res.status(503).json(fail("Status transaksi belum bisa diperiksa ke Midtrans. Kirim ulang notifikasi nanti."));
    }
    return galatServer(res, error);
  }
}

function kirimHalaman(res: Response, status: number, html: (nonce: string) => string) {
  const nonce = randomBytes(16).toString("base64");
  res.setHeader("Content-Security-Policy", `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`);
  res.setHeader("Cache-Control", "no-store");
  res.status(status).type("html").send(html(nonce));
}

const POLA_ORDER_ID = /^[A-Za-z0-9-]{1,100}$/;
const POLA_TANDA = /^[A-Za-z0-9_-]{32}$/;

export function halamanSelesaiLama(_req: Request, res: Response) {
  kirimHalaman(res, 200, halamanUmumHtml);
}

export async function halamanSelesaiMidtrans(req: Request, res: Response) {
  const orderId = String(req.params.orderId ?? "");
  const tanda = String(req.params.tanda ?? "");
  if (!POLA_ORDER_ID.test(orderId) || !POLA_TANDA.test(tanda) || !cocokTandaHalamanSelesai(orderId, tanda)) {
    return kirimHalaman(res, 404, halamanUmumHtml);
  }
  let ringkasan: RingkasanHalamanSelesai | null = null;
  try {
    ringkasan = await ringkasanHalamanSelesai(orderId);
  } catch (error) {
    logger.error({ orderId, err: error }, "Gagal menyiapkan halaman selesai pembayaran");
  }
  kirimHalaman(res, ringkasan ? 200 : 404, (nonce) => halamanSelesaiHtml(ringkasan, nonce));
}