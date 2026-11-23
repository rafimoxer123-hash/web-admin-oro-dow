import type { Request, Response } from "express";
import { urlFotoPublik } from "../config";
import { PesananModel } from "../models/pesananModel";
import { ProdukModel } from "../models/produkModel";
import { StatistikModel } from "../models/statistikModel";
import { TokoSuperModel, type TokoSuperRow } from "../models/tokoSuperModel";
import { UserModel } from "../models/userModel";
import { catatAudit } from "../services/audit";
import { validateIdProduk, validateStatusAkun, validateTokoEdit } from "../validators";
import { fail, galatServer } from "./helpers";

const toDto = (r: TokoSuperRow) => ({
  id: r.id,
  nama: r.nama,
  pemilik: r.pemilik,
  lokasi: r.lokasi,
  telepon: r.telepon,
  foto: urlFotoPublik(r.foto),
  email: r.email,
  status: r.status ?? "menunggu",
  terdaftarPada: r.dibuat_pada.toISOString(),
  jumlahProduk: Number(r.produk),
  jumlahPesanan: Number(r.pesanan),
  pendapatan: Number(r.pendapatan),
  pesananTerakhir: r.pesanan_terakhir ? r.pesanan_terakhir.toISOString() : null,
});

// GET /api/super/overview  → ringkasan seluruh pasar
export async function ringkasan(_req: Request, res: Response) {
  try {
    const [platform, teratas] = await Promise.all([StatistikModel.ringkasanPlatform(), StatistikModel.tokoTeratas(5)]);
    res.json({ status: "success", data: { ...platform, tokoTeratas: teratas } });
  } catch (error) {
    galatServer(res, error);
  }
}

// GET /api/super/stores  → semua toko beserta pemilik dan angka ringkas
export async function daftar(_req: Request, res: Response) {
  try {
    res.json({ status: "success", data: (await TokoSuperModel.semua()).map(toDto) });
  } catch (error) {
    galatServer(res, error);
  }
}

// GET /api/super/stores/:id  → detail satu toko: data, produk, dan pesanan terbaru
export async function detail(req: Request, res: Response) {
  const id = validateIdProduk(req.params.id);
  if (!id.ok) return res.status(400).json(fail("ID toko tidak valid."));
  try {
    const toko = await TokoSuperModel.ambil(id.data);
    if (!toko) return res.status(404).json(fail("Toko tidak ditemukan."));
    const [produk, pesanan] = await Promise.all([ProdukModel.semua(id.data), PesananModel.cari(id.data, { limit: 5 })]);
    res.json({
      status: "success",
      data: {
        toko: toDto(toko),
        produk: produk.map((p) => ({ id: p.id, nama: p.nama, kategori: p.kategori, harga: p.harga, stok: p.stok, aktif: Boolean(p.aktif) })),
        pesananTerbaru: pesanan,
      },
    });
  } catch (error) {
    galatServer(res, error);
  }
}

// PATCH /api/super/stores/:id  { nama, pemilik, lokasi, telepon }
export async function ubah(req: Request, res: Response) {
  const id = validateIdProduk(req.params.id);
  if (!id.ok) return res.status(400).json(fail("ID toko tidak valid."));
  const v = validateTokoEdit(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));

  try {
    if (!(await TokoSuperModel.ubahData(id.data, v.data))) return res.status(404).json(fail("Toko tidak ditemukan."));
    await catatAudit(req.user!.id, "super_ubah_toko", "toko", id.data, v.data.nama);
    const toko = await TokoSuperModel.ambil(id.data);
    res.json({ status: "success", data: toko ? toDto(toko) : null });
  } catch (error) {
    galatServer(res, error);
  }
}

// PATCH /api/super/stores/:id/status  { "status": "aktif" | "menunggu" | "ditangguhkan" }
export async function ubahStatus(req: Request, res: Response) {
  const id = validateIdProduk(req.params.id);
  if (!id.ok) return res.status(400).json(fail("ID toko tidak valid."));
  const v = validateStatusAkun(req.body?.status);
  if (!v.ok) return res.status(400).json(fail(v.message));

  try {
    if (!(await UserModel.ubahStatusByToko(id.data, v.data))) return res.status(404).json(fail("Toko atau akun pemiliknya tidak ditemukan."));
    await catatAudit(req.user!.id, `super_status_toko_${v.data}`, "toko", id.data);
    res.json({ status: "success", data: { id: id.data, status: v.data } });
  } catch (error) {
    galatServer(res, error);
  }
}
