import type { Request, Response } from "express";
import { PesananModel } from "../models/pesananModel";
import { catatAudit } from "../services/audit";
import { batalkanPesanan, segarkanPembayaran } from "../services/pembayaran";
import { PESAN_BAYAR } from "../services/pembayaranStatus";
import { STATUS_BERIKUTNYA, STATUS_PESANAN, type StatusPesanan } from "../types";
import { validateKodePesanan, validateStatusPesanan } from "../validators";
import { fail, galatServer, integerQuery, tokoDari } from "./helpers";
import { balasGalatPembayaran } from "./paymentController";

const isStatus = (v: unknown): v is StatusPesanan => STATUS_PESANAN.includes(v as StatusPesanan);
const isTanggal = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const parsed = new Date(`${v}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === v;
};

// GET /api/orders?status=Baru&limit=3
export async function daftar(req: Request, res: Response) {
  const { status, limit, page, q, bayar, tanggal } = req.query;
  if (status !== undefined && !isStatus(status)) {
    return res.status(400).json(fail("Status tidak valid."));
  }
  if (page !== undefined) {
    const halaman = integerQuery(page, 1, 1, 1_000_000);
    const batas = integerQuery(limit, 8, 1, 100);
    if (halaman === null) return res.status(400).json(fail("Halaman harus bilangan bulat positif."));
    if (batas === null) return res.status(400).json(fail("Jumlah data per halaman harus bilangan bulat 1–100."));
    if (q !== undefined && (typeof q !== "string" || q.length > 120)) return res.status(400).json(fail("Pencarian maksimal 120 karakter."));
    if (bayar !== undefined && (typeof bayar !== "string" || !["E-Wallet / Instant", "Transfer Bank (Virtual Account)", "Tunai (COD)"].includes(bayar))) {
      return res.status(400).json(fail("Kategori pembayaran tidak valid."));
    }
    if (tanggal !== undefined && !isTanggal(tanggal)) {
      return res.status(400).json(fail("Tanggal harus berformat YYYY-MM-DD."));
    }

    try {
      const hasil = await PesananModel.halaman(tokoDari(req), {
        page: halaman,
        limit: batas,
        status: status as StatusPesanan | undefined,
        query: typeof q === "string" ? q.trim() : undefined,
        kategoriBayar: bayar as "E-Wallet / Instant" | "Transfer Bank (Virtual Account)" | "Tunai (COD)" | undefined,
        tanggal: tanggal as string | undefined,
      });
      return res.json({ status: "success", ...hasil });
    } catch (error) {
      return galatServer(res, error);
    }
  }

  const batas = limit === undefined ? undefined : Number(limit);
  if (batas !== undefined && (!Number.isInteger(batas) || batas < 1 || batas > 200)) {
    return res.status(400).json(fail("Limit harus bilangan bulat 1–200."));
  }

  try {
    const data = await PesananModel.cari(tokoDari(req), { status: status as StatusPesanan | undefined, limit: batas });
    res.json({ status: "success", data });
  } catch (error) {
    galatServer(res, error);
  }
}

// GET /api/orders/:kode
export async function detail(req: Request, res: Response) {
  const vKode = validateKodePesanan(req.params.kode);
  if (!vKode.ok) return res.status(400).json(fail(vKode.message));
  try {
    const tokoId = tokoDari(req);
    const id = await PesananModel.idMilikToko(vKode.data, tokoId);
    if (!id) return res.status(404).json(fail("Pesanan tidak ditemukan."));
    // Status bayar ditanyakan ke Midtrans (paling cepat tiap 15 detik) dan batas bayar diperiksa; galatnya hanya dicatat
    await segarkanPembayaran(id, 15_000);
    const [pesanan] = await PesananModel.cari(tokoId, { kode: vKode.data });
    if (!pesanan) return res.status(404).json(fail("Pesanan tidak ditemukan."));
    res.json({ status: "success", data: pesanan });
  } catch (error) {
    galatServer(res, error);
  }
}

// PATCH /api/orders/:kode/status  { "status": "Diproses" }
// Pesanan non-COD baru boleh diterima/diselesaikan setelah lunas; penolakan (Dibatalkan) hanya untuk pesanan Baru
// yang belum dibayar online, dan ikut membatalkan sesi Midtrans yang masih terbuka.
export async function ubahStatus(req: Request, res: Response) {
  const vKode = validateKodePesanan(req.params.kode);
  if (!vKode.ok) return res.status(400).json(fail(vKode.message));
  const vStatus = validateStatusPesanan(req.body?.status);
  if (!vStatus.ok) return res.status(400).json(fail(vStatus.message));
  const status = vStatus.data;

  try {
    const tokoId = tokoDari(req);
    const id = await PesananModel.idMilikToko(vKode.data, tokoId);
    let [pesanan] = await PesananModel.cari(tokoId, { kode: vKode.data });
    if (!id || !pesanan) return res.status(404).json(fail("Pesanan tidak ditemukan."));
    const tolak = pesanan.status === "Baru" && status === "Dibatalkan";
    if (STATUS_BERIKUTNYA[pesanan.status] !== status && !tolak) {
      return res.status(400).json(fail(`Pesanan berstatus ${pesanan.status} tidak dapat diubah menjadi ${status}.`));
    }

    if (tolak) {
      await batalkanPesanan(id, "toko");
      await catatAudit(req.user!.id, "tolak_pesanan", "pesanan", null, vKode.data);
    } else {
      if (!pesanan.bisaDiproses) {
        // Bisa jadi baru saja dibayar (webhook Midtrans tidak menjangkau localhost): tanyakan dulu ke Midtrans
        await segarkanPembayaran(id, 3_000);
        [pesanan] = await PesananModel.cari(tokoId, { kode: vKode.data });
        if (!pesanan) return res.status(404).json(fail("Pesanan tidak ditemukan."));
        if (pesanan.status === "Dibatalkan") return res.status(409).json(fail("Pesanan sudah dibatalkan."));
        if (!pesanan.bisaDiproses) return res.status(409).json(fail(PESAN_BAYAR.belumDibayarToko));
      }
      // Bersyarat status lama dan lunas: perubahan bersamaan (mis. dibatalkan otomatis) tidak tertimpa
      if (!(await PesananModel.ubahStatus(vKode.data, tokoId, pesanan.status, status as "Diproses" | "Selesai"))) {
        const [terkini] = await PesananModel.cari(tokoId, { kode: vKode.data });
        if (terkini && terkini.status === pesanan.status && !terkini.bisaDiproses) return res.status(409).json(fail(PESAN_BAYAR.belumDibayarToko));
        return res.status(409).json(fail("Status pesanan baru saja berubah. Muat ulang lalu coba lagi."));
      }
    }
    const [hasil] = await PesananModel.cari(tokoId, { kode: vKode.data });
    res.json({ status: "success", data: hasil ?? { ...pesanan, status } });
  } catch (error) {
    balasGalatPembayaran(res, error);
  }
}
