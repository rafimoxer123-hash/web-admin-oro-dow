import type { Request, Response } from "express";
import { HargaAcuanModel } from "../models/hargaAcuanModel";
import { LogAuditModel } from "../models/logAuditModel";
import { catatAudit } from "../services/audit";
import { validateAcuan, validateIdProduk } from "../validators";
import { fail, galatServer } from "./helpers";

// GET /api/super/audit?limit=100  → log aktivitas terbaru
export async function daftarAudit(req: Request, res: Response) {
  const limit = req.query.limit === undefined ? 100 : Number(req.query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) return res.status(400).json(fail("Limit harus bilangan bulat 1–500."));
  try {
    res.json({ status: "success", data: await LogAuditModel.terbaru(limit) });
  } catch (error) {
    galatServer(res, error);
  }
}

const toDto = (r: { id: number; kata_kunci: string; harga_min: number; harga_maks: number }) => ({ id: r.id, kataKunci: r.kata_kunci, min: r.harga_min, maks: r.harga_maks });
const pesanDuplikat = fail("Kata kunci itu sudah ada.", { kataKunci: "Kata kunci itu sudah ada." });

// GET /api/super/price-ranges  → seluruh harga acuan pasar
export async function daftarHarga(_req: Request, res: Response) {
  try {
    res.json({ status: "success", data: (await HargaAcuanModel.semua()).map(toDto) });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/super/price-ranges  { kataKunci, min, maks }
export async function tambahHarga(req: Request, res: Response) {
  const v = validateAcuan(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  try {
    const id = await HargaAcuanModel.tambah(v.data.kataKunci, v.data.min, v.data.maks);
    await catatAudit(req.user!.id, "super_tambah_harga", "harga_acuan", id, v.data.kataKunci);
    res.status(201).json({ status: "success", data: { id, ...v.data } });
  } catch (error) {
    if ((error as { code?: string }).code === "ER_DUP_ENTRY") return res.status(409).json(pesanDuplikat);
    galatServer(res, error);
  }
}

// PATCH /api/super/price-ranges/:id  { kataKunci, min, maks }
export async function ubahHarga(req: Request, res: Response) {
  const id = validateIdProduk(req.params.id);
  if (!id.ok) return res.status(400).json(fail("ID tidak valid."));
  const v = validateAcuan(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  try {
    if (!(await HargaAcuanModel.ubah(id.data, v.data.kataKunci, v.data.min, v.data.maks))) return res.status(404).json(fail("Harga acuan tidak ditemukan."));
    await catatAudit(req.user!.id, "super_ubah_harga", "harga_acuan", id.data, v.data.kataKunci);
    res.json({ status: "success", data: { id: id.data, ...v.data } });
  } catch (error) {
    if ((error as { code?: string }).code === "ER_DUP_ENTRY") return res.status(409).json(pesanDuplikat);
    galatServer(res, error);
  }
}

// DELETE /api/super/price-ranges/:id
export async function hapusHarga(req: Request, res: Response) {
  const id = validateIdProduk(req.params.id);
  if (!id.ok) return res.status(400).json(fail("ID tidak valid."));
  try {
    if (!(await HargaAcuanModel.hapus(id.data))) return res.status(404).json(fail("Harga acuan tidak ditemukan."));
    await catatAudit(req.user!.id, "super_hapus_harga", "harga_acuan", id.data);
    res.json({ status: "success", data: { id: id.data } });
  } catch (error) {
    galatServer(res, error);
  }
}
