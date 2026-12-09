import type { Request, Response } from "express";
import { urlFotoPublik } from "../config";
import { nomorWa } from "../utils/telepon";
import { ProdukModel } from "../models/produkModel";
import { TokoModel, type TokoPublikRow } from "../models/tokoModel";
import { KATEGORI_PRODUK, type KategoriProduk } from "../types";
import { validateIdProduk } from "../validators";
import { fail, galatServer } from "./helpers";

// Endpoint untuk pembeli (aplikasi mobile): tanpa login, hanya data yang aman dibaca publik.
// Hanya toko yang akunnya sudah diverifikasi pengelola yang tampil. Email pemilik tidak dikirim; nomor WhatsApp toko
// sengaja dikirim (dalam bentuk internasional) agar pembeli bisa menghubungi toko.

const toDto = (r: TokoPublikRow) => ({
  id: r.id,
  nama: r.nama,
  lokasi: r.lokasi,
  foto: urlFotoPublik(r.foto),
  // Identitas toko untuk pembeli
  pemilik: r.pemilik,
  whatsapp: nomorWa(r.telepon),
  deskripsi: r.deskripsi,
  jamBuka: r.jam_buka,
  jamTutup: r.jam_tutup,
  terdaftarSejak: r.dibuat_pada.toISOString(),
  jumlahProduk: Number(r.produk),
  // Rata-rata rating pembeli (1 desimal); null bila belum ada ulasan
  rating: r.rating === null ? null : Math.round(Number(r.rating) * 10) / 10,
  jumlahUlasan: Number(r.ulasan),
});

// GET /api/public/stores?q=warung
export async function daftarToko(req: Request, res: Response) {
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 60) : "";
  try {
    res.json({ status: "success", data: (await TokoModel.daftarPublik(q)).map(toDto) });
  } catch (error) {
    galatServer(res, error);
  }
}

// GET /api/public/stores/:id
export async function detailToko(req: Request, res: Response) {
  const id = validateIdProduk(req.params.id);
  if (!id.ok) return res.status(400).json(fail("ID toko tidak valid."));
  try {
    const toko = await TokoModel.publikById(id.data);
    if (!toko) return res.status(404).json(fail("Toko tidak ditemukan."));
    res.json({ status: "success", data: toDto(toko) });
  } catch (error) {
    galatServer(res, error);
  }
}

// GET /api/public/stores/:id/products?kategori=Minuman  → hanya produk yang diaktifkan pedagang
export async function menuToko(req: Request, res: Response) {
  const id = validateIdProduk(req.params.id);
  if (!id.ok) return res.status(400).json(fail("ID toko tidak valid."));
  const { kategori } = req.query;
  if (kategori !== undefined && !KATEGORI_PRODUK.includes(kategori as KategoriProduk)) return res.status(400).json(fail("Kategori tidak valid."));

  try {
    if (!(await TokoModel.publikById(id.data))) return res.status(404).json(fail("Toko tidak ditemukan."));
    const rows = await ProdukModel.aktifPublik(id.data, kategori as KategoriProduk | undefined);
    res.json({
      status: "success",
      data: rows.map((r) => ({ id: r.id, nama: r.nama, kategori: r.kategori, harga: r.harga, tersedia: r.stok > 0, foto: urlFotoPublik(r.foto) })),
    });
  } catch (error) {
    galatServer(res, error);
  }
}
