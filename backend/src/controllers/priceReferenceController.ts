import type { Request, Response } from "express";
import { bersihkanTeks } from "../ai/guard";
import { cariAcuan } from "../services/pricing";
import { KATEGORI_PRODUK, type KategoriProduk } from "../types";
import { fail, galatServer } from "./helpers";

// GET /api/price-reference?nama=es jeruk&kategori=Minuman  → rentang harga wajar untuk produk tersebut
export async function cari(req: Request, res: Response) {
  const { kategori } = req.query;
  if (!KATEGORI_PRODUK.includes(kategori as KategoriProduk)) return res.status(400).json(fail("Kategori tidak valid."));
  const nama = typeof req.query.nama === "string" ? bersihkanTeks(req.query.nama, 100) : "";

  try {
    res.json({ status: "success", data: await cariAcuan(nama, kategori as KategoriProduk) });
  } catch (error) {
    galatServer(res, error);
  }
}
