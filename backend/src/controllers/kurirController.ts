import type { Request, Response } from "express";
import { headerWebhookBiteship, modeProduksi, rahasiaWebhookBiteship } from "../config";
import { catatAudit } from "../services/audit";
import { bacaIsiWebhook, cekHeaderWebhook, GalatBiteship } from "../services/biteship";
import { batalkanKurir, GalatKurir, infoKurir, panggilKurir, prosesWebhookBiteship, tarifKurir } from "../services/kurir";
import { logger } from "../services/logger";
import { validateBatalKurir, validateKodePesanan, validatePanggilKurir } from "../validators";
import { fail, galatServer, tokoDari } from "./helpers";

// Kurir on-demand untuk pedagang (GoSend/GrabExpress lewat Biteship, atau simulasi saat pengembangan).
// Galat yang diketahui dibalas dengan pesan ramah: 400 syarat belum terpenuhi, 404 pesanan tidak ada,
// 409 masih ada kurir aktif / tidak bisa dibatalkan, 502 layanan kurir bermasalah, 503 fitur belum diaktifkan.

function balasGalat(res: Response, error: unknown) {
  if (error instanceof GalatKurir || error instanceof GalatBiteship) return res.status(error.status).json(fail(error.message));
  return galatServer(res, error);
}

// GET /api/orders/:kode/kurir
export async function info(req: Request, res: Response) {
  const vKode = validateKodePesanan(req.params.kode);
  if (!vKode.ok) return res.status(400).json(fail(vKode.message));
  try {
    res.json({ status: "success", data: await infoKurir(tokoDari(req), vKode.data) });
  } catch (error) {
    balasGalat(res, error);
  }
}

// GET /api/orders/:kode/kurir/tarif
export async function tarif(req: Request, res: Response) {
  const vKode = validateKodePesanan(req.params.kode);
  if (!vKode.ok) return res.status(400).json(fail(vKode.message));
  try {
    res.json({ status: "success", data: await tarifKurir(tokoDari(req), vKode.data) });
  } catch (error) {
    balasGalat(res, error);
  }
}

// POST /api/orders/:kode/kurir  { "kurir": "gojek"|"grab", "layanan": "instant"|"same_day"|"instant_car" }
export async function panggil(req: Request, res: Response) {
  const vKode = validateKodePesanan(req.params.kode);
  if (!vKode.ok) return res.status(400).json(fail(vKode.message));
  const v = validatePanggilKurir(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  try {
    const pengiriman = await panggilKurir(tokoDari(req), vKode.data, v.data.kurir, v.data.layanan);
    await catatAudit(req.user!.id, "panggil_kurir", "pengiriman", pengiriman.id, `${vKode.data} · ${pengiriman.namaLayanan} · Rp${pengiriman.harga}${pengiriman.simulasi ? " · simulasi" : ""}`);
    res.status(201).json({ status: "success", data: pengiriman });
  } catch (error) {
    balasGalat(res, error);
  }
}

// POST /api/orders/:kode/kurir/batal  { "alasan"?: string }
export async function batal(req: Request, res: Response) {
  const vKode = validateKodePesanan(req.params.kode);
  if (!vKode.ok) return res.status(400).json(fail(vKode.message));
  const v = validateBatalKurir(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  try {
    const { pengiriman, kode } = await batalkanKurir(tokoDari(req), vKode.data, v.data.alasan);
    await catatAudit(req.user!.id, "batal_kurir", "pengiriman", pengiriman.id, `${kode} · ${pengiriman.namaLayanan}${v.data.alasan ? ` · ${v.data.alasan}` : ""}`);
    res.json({ status: "success", data: pengiriman });
  } catch (error) {
    balasGalat(res, error);
  }
}

// POST /api/public/webhooks/biteship  (tanpa login; diamankan header rahasia BITESHIP_WEBHOOK_HEADER/SECRET)
// Isi permintaan sampai di sini sebagai Buffer mentah (lihat index.ts) agar ping pendaftaran tanpa isi tetap dibalas 200.
export async function webhookBiteship(req: Request, res: Response) {
  const isi = bacaIsiWebhook(req.body);
  // Ping saat URL webhook didaftarkan di dashboard Biteship: tidak berisi apa pun, cukup dibalas 200
  if (isi === null) return res.json({ status: "success" });

  const cek = cekHeaderWebhook(req.headers, headerWebhookBiteship(), rahasiaWebhookBiteship(), modeProduksi());
  if (cek === "belum_diatur") {
    logger.error("Webhook Biteship ditolak: BITESHIP_WEBHOOK_HEADER dan BITESHIP_WEBHOOK_SECRET wajib diatur di production");
    return res.status(503).json(fail("Webhook kurir belum dikonfigurasi di server."));
  }
  if (cek === "ditolak") return res.status(401).json(fail("Header rahasia webhook tidak valid."));
  if (cek === "tanpa_rahasia") {
    logger.warn("Webhook Biteship diterima tanpa pemeriksaan header rahasia (hanya di luar production); atur BITESHIP_WEBHOOK_HEADER dan BITESHIP_WEBHOOK_SECRET");
  }
  if (isi === "tidak_valid") return res.status(400).json(fail("Isi webhook bukan JSON yang valid."));

  try {
    const hasil = await prosesWebhookBiteship(isi);
    res.json({ status: "success", data: { hasil } });
  } catch (error) {
    galatServer(res, error);
  }
}
