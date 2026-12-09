import type { Request, Response } from "express";
import { TokoModel } from "../models/tokoModel";
import { UlasanModel, type UlasanRow } from "../models/ulasanModel";
import { validateIdProduk, validateRatingToko } from "../validators";
import { fail, galatServer, tokoDari } from "./helpers";

// Rating dan ulasan toko oleh pembeli (aplikasi mobile).
// - Pembeli: memberi/mengubah rating (wajib login) dan membaca ulasan publik (nama disamarkan).
// - Pedagang: membaca ulasan tokonya sendiri (nama lengkap pembeli).
// - Super admin: membaca ulasan seluruh toko (nama dan email pembeli).

const BATAS_PUBLIK = 50;
const BATAS_STAF = 500;

/** "Albar Athaillah" → "Albar A." agar nama lengkap pembeli tidak tampil ke publik. */
function samarkanNama(nama: string): string {
  const bagian = nama.trim().split(/\s+/);
  if (bagian.length <= 1) return bagian[0] ?? "Pembeli";
  return `${bagian[0]} ${bagian[bagian.length - 1][0].toUpperCase()}.`;
}

const dasar = (r: UlasanRow) => ({
  id: r.id,
  rating: Number(r.rating),
  komentar: r.komentar,
  dibuatPada: r.dibuat_pada.toISOString(),
  diubahPada: r.diubah_pada.toISOString(),
});

// GET /api/public/stores/:id/reviews  → ulasan terbaru toko untuk pembeli
export async function ulasanPublik(req: Request, res: Response) {
  const id = validateIdProduk(req.params.id);
  if (!id.ok) return res.status(400).json(fail("ID toko tidak valid."));
  try {
    if (!(await TokoModel.publikById(id.data))) return res.status(404).json(fail("Toko tidak ditemukan."));
    const [statistik, rows] = await Promise.all([UlasanModel.statistik(id.data), UlasanModel.daftar(id.data, BATAS_PUBLIK)]);
    res.json({ status: "success", data: { ringkasan: statistik, ulasan: rows.map((r) => ({ ...dasar(r), pembeli: samarkanNama(r.pembeli) })) } });
  } catch (error) {
    galatServer(res, error);
  }
}

// GET /api/store/reviews  → ulasan untuk toko milik pedagang yang login
export async function ulasanTokoSaya(req: Request, res: Response) {
  try {
    const tokoId = tokoDari(req);
    const [statistik, rows] = await Promise.all([UlasanModel.statistik(tokoId), UlasanModel.daftar(tokoId, BATAS_STAF)]);
    res.json({ status: "success", data: { ringkasan: statistik, ulasan: rows.map((r) => ({ ...dasar(r), pembeli: r.pembeli })) } });
  } catch (error) {
    galatServer(res, error);
  }
}

// GET /api/super/reviews?toko=ID  → ulasan seluruh toko (atau satu toko) untuk super admin
export async function ulasanSuper(req: Request, res: Response) {
  let tokoId: number | null = null;
  if (req.query.toko !== undefined && req.query.toko !== "") {
    const id = validateIdProduk(req.query.toko);
    if (!id.ok) return res.status(400).json(fail("ID toko tidak valid."));
    tokoId = id.data;
  }
  try {
    const [statistik, rows] = await Promise.all([UlasanModel.statistik(tokoId), UlasanModel.daftar(tokoId, BATAS_STAF)]);
    res.json({
      status: "success",
      data: {
        ringkasan: statistik,
        ulasan: rows.map((r) => ({ ...dasar(r), pembeli: r.pembeli, email: r.email, pembeliId: r.pembeli_id, tokoId: r.toko_id, toko: r.toko })),
      },
    });
  } catch (error) {
    galatServer(res, error);
  }
}

// GET /api/buyer/stores/:id/rating  → rating milik pembeli ini (null bila belum pernah)
export async function ratingSaya(req: Request, res: Response) {
  const id = validateIdProduk(req.params.id);
  if (!id.ok) return res.status(400).json(fail("ID toko tidak valid."));
  try {
    if (!(await TokoModel.publikById(id.data))) return res.status(404).json(fail("Toko tidak ditemukan."));
    res.json({ status: "success", data: await UlasanModel.milikPembeli(id.data, req.user!.id) });
  } catch (error) {
    galatServer(res, error);
  }
}

// PUT /api/buyer/stores/:id/rating  { rating: 1-5, komentar? }  → menyimpan atau mengganti rating
export async function beriRating(req: Request, res: Response) {
  const id = validateIdProduk(req.params.id);
  if (!id.ok) return res.status(400).json(fail("ID toko tidak valid."));
  const v = validateRatingToko(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  try {
    if (!(await TokoModel.publikById(id.data))) return res.status(404).json(fail("Toko tidak ditemukan."));
    await UlasanModel.simpan(id.data, req.user!.id, v.data.rating, v.data.komentar);
    res.json({ status: "success", data: { ...v.data, ...(await UlasanModel.ringkasan(id.data)) } });
  } catch (error) {
    galatServer(res, error);
  }
}
