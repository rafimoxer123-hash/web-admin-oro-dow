import type { Request, Response } from "express";
import { AlamatModel } from "../models/alamatModel";
import { validateIdProduk, validateAlamatBaru } from "../validators";
import { fail, galatServer } from "./helpers";

// Alamat tersimpan tiap akun pembeli (aplikasi mobile). Selalu dibatasi pada pemilik token.

const MAKS_ALAMAT = 10;

// GET /api/buyer/addresses
export async function daftarAlamat(req: Request, res: Response) {
  try {
    res.json({ status: "success", data: await AlamatModel.daftar(req.user!.id) });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/buyer/addresses  { label, alamat, detail?, lat?, lng?, utama? }
export async function tambahAlamat(req: Request, res: Response) {
  const v = validateAlamatBaru(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  try {
    if ((await AlamatModel.jumlah(req.user!.id)) >= MAKS_ALAMAT) return res.status(409).json(fail(`Maksimal ${MAKS_ALAMAT} alamat tersimpan. Hapus salah satu dulu.`));
    const { utama, ...data } = v.data;
    const id = await AlamatModel.tambah(req.user!.id, data, utama);
    const baru = (await AlamatModel.daftar(req.user!.id)).find((a) => a.id === id);
    res.status(201).json({ status: "success", data: baru });
  } catch (error) {
    galatServer(res, error);
  }
}

// PATCH /api/buyer/addresses/:id/primary  → menjadikan alamat ini alamat utama
export async function jadikanUtama(req: Request, res: Response) {
  const id = validateIdProduk(req.params.id);
  if (!id.ok) return res.status(400).json(fail("ID alamat tidak valid."));
  try {
    if (!(await AlamatModel.jadikanUtama(req.user!.id, id.data))) return res.status(404).json(fail("Alamat tidak ditemukan."));
    res.json({ status: "success", data: await AlamatModel.daftar(req.user!.id) });
  } catch (error) {
    galatServer(res, error);
  }
}

// DELETE /api/buyer/addresses/:id
export async function hapusAlamat(req: Request, res: Response) {
  const id = validateIdProduk(req.params.id);
  if (!id.ok) return res.status(400).json(fail("ID alamat tidak valid."));
  try {
    if (!(await AlamatModel.hapus(req.user!.id, id.data))) return res.status(404).json(fail("Alamat tidak ditemukan."));
    res.json({ status: "success", data: await AlamatModel.daftar(req.user!.id) });
  } catch (error) {
    galatServer(res, error);
  }
}
