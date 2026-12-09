import type { Request, Response } from "express";
import { ProdukModel, type Perubahan } from "../models/produkModel";
import { cariAcuan, periksaHarga } from "../services/pricing";
import { urlFotoPublik } from "../config";
import { hapusFoto, terimaFoto } from "../services/penyimpanan";
import { KATEGORI_PRODUK, type KategoriProduk, type ProdukDto, type ProdukRow } from "../types";
import { validateIdProduk, validateProdukBaru, validateProdukPatch } from "../validators";
import { fail, galatServer, integerQuery, tokoDari } from "./helpers";

const toDto = (r: ProdukRow): ProdukDto => ({
  id: r.id,
  nama: r.nama,
  kategori: r.kategori,
  harga: r.harga,
  stok: r.stok,
  aktif: Boolean(r.aktif),
  foto: urlFotoPublik(r.foto),
});

// GET /api/products
export async function daftar(req: Request, res: Response) {
  try {
    if (req.query.page !== undefined) {
      const page = integerQuery(req.query.page, 1, 1, 1_000_000);
      const limit = integerQuery(req.query.limit, 8, 1, 100);
      const query = req.query.q;
      const kategori = req.query.kategori;
      const ketersediaan = req.query.ketersediaan;
      if (page === null) return res.status(400).json(fail("Halaman harus bilangan bulat positif."));
      if (limit === null) return res.status(400).json(fail("Jumlah data per halaman harus bilangan bulat 1–100."));
      if (query !== undefined && (typeof query !== "string" || query.length > 100)) return res.status(400).json(fail("Pencarian maksimal 100 karakter."));
      if (kategori !== undefined && (typeof kategori !== "string" || !KATEGORI_PRODUK.includes(kategori as KategoriProduk))) {
        return res.status(400).json(fail("Kategori produk tidak valid."));
      }
      if (ketersediaan !== undefined && (typeof ketersediaan !== "string" || !["Aktif", "Nonaktif", "Stok habis"].includes(ketersediaan))) {
        return res.status(400).json(fail("Filter ketersediaan tidak valid."));
      }

      const hasil = await ProdukModel.halaman(tokoDari(req), {
        page,
        limit,
        query: typeof query === "string" ? query.trim() : undefined,
        kategori: kategori as KategoriProduk | undefined,
        ketersediaan: ketersediaan as "Aktif" | "Nonaktif" | "Stok habis" | undefined,
      });
      return res.json({ status: "success", ...hasil, data: hasil.data.map(toDto) });
    }

    res.json({ status: "success", data: (await ProdukModel.semua(tokoDari(req))).map(toDto) });
  } catch (error) {
    galatServer(res, error);
  }
}

// GET /api/products/stats  → ringkasan untuk kartu di halaman Menu
export async function statistik(req: Request, res: Response) {
  try {
    res.json({ status: "success", data: await ProdukModel.statistik(tokoDari(req)) });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/products  { nama, kategori, harga, stok, fotoKey? (sudah diunggah ke cloud) | foto? (base64 JPG/PNG, maks. 2 MB) }
export async function tambah(req: Request, res: Response) {
  const v = validateProdukBaru(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  const { nama, kategori, harga, stok } = v.data;
  const tokoId = tokoDari(req);

  const salahHarga = periksaHarga(harga, await cariAcuan(nama, kategori));
  if (salahHarga) return res.status(400).json(fail(salahHarga, { harga: salahHarga }));

  // Foto bersifat opsional; bila tidak ada, kartu produk memakai gambar bawaan
  let foto: string | null = null;
  if (req.body?.foto || req.body?.fotoKey) {
    const g = await terimaFoto(tokoId, `produk-${tokoId}`, { key: req.body.fotoKey, base64: req.body.foto });
    if (!g.ok) return res.status(g.status).json(fail(g.message, { foto: g.message }));
    foto = g.alamat;
  }

  try {
    const id = await ProdukModel.tambah({ tokoId, nama, kategori, harga, stok, foto });
    res.status(201).json({ status: "success", data: toDto(await ProdukModel.ambil(id)) });
  } catch (error) {
    await hapusFoto(foto, tokoId, `produk-${tokoId}`); // jangan tinggalkan berkas yatim bila penyimpanan gagal
    galatServer(res, error);
  }
}

// PATCH /api/products/:id  { nama?, kategori?, aktif?, stok?, harga?, fotoKey? | foto? (base64 JPG/PNG, maks. 2 MB) }
export async function ubah(req: Request, res: Response) {
  const vId = validateIdProduk(req.params.id);
  if (!vId.ok) return res.status(400).json(fail(vId.message));
  const id = vId.data;

  const tokoId = tokoDari(req);
  const gantiFoto = Boolean(req.body?.foto || req.body?.fotoKey);
  const v = validateProdukPatch(gantiFoto ? { ...req.body, foto: undefined, fotoKey: undefined } : req.body);
  // Hanya foto yang diubah → tetap sah walau tidak ada kolom lain
  if (!v.ok && !(gantiFoto && v.errors.body)) return res.status(400).json(fail(v.message));

  const perubahan: Perubahan = v.ok ? { ...v.data } : {};

  try {
    const lama = await ProdukModel.cari(id, tokoId);
    if (!lama) return res.status(404).json(fail("Produk tidak ditemukan."));

    // Harga yang diubah harus wajar untuk nama/kategori produk (nilai baru bila ikut diubah, kalau tidak yang tersimpan)
    if (v.ok && v.data.harga !== undefined && (v.data.harga !== lama.harga || v.data.nama !== undefined || v.data.kategori !== undefined)) {
      const salahHarga = periksaHarga(v.data.harga, await cariAcuan(v.data.nama ?? lama.nama, v.data.kategori ?? lama.kategori));
      if (salahHarga) return res.status(400).json(fail(salahHarga, { harga: salahHarga }));
    }

    let fotoBaru: string | null = null;
    if (gantiFoto) {
      const g = await terimaFoto(tokoId, `produk-${tokoId}`, { key: req.body.fotoKey, base64: req.body.foto });
      if (!g.ok) return res.status(g.status).json(fail(g.message, { foto: g.message }));
      fotoBaru = g.alamat;
      perubahan.foto = fotoBaru;
    }

    try {
      if (!(await ProdukModel.ubah(id, tokoId, perubahan))) {
        await hapusFoto(fotoBaru, tokoId, `produk-${tokoId}`);
        return res.status(404).json(fail("Produk tidak ditemukan."));
      }
    } catch (error) {
      await hapusFoto(fotoBaru, tokoId, `produk-${tokoId}`);
      throw error;
    }
    if (fotoBaru) await hapusFoto(lama.foto, tokoId, `produk-${tokoId}`);

    res.json({ status: "success", data: toDto(await ProdukModel.ambil(id)) });
  } catch (error) {
    galatServer(res, error);
  }
}

// DELETE /api/products/:id
export async function hapus(req: Request, res: Response) {
  const vId = validateIdProduk(req.params.id);
  if (!vId.ok) return res.status(400).json(fail(vId.message));
  const id = vId.data;
  const tokoId = tokoDari(req);

  try {
    const lama = await ProdukModel.cari(id, tokoId);
    if (!lama) return res.status(404).json(fail("Produk tidak ditemukan."));

    if (!(await ProdukModel.hapus(id, tokoId))) {
      return res.status(404).json(fail("Produk tidak ditemukan."));
    }

    await hapusFoto(lama.foto, tokoId, `produk-${tokoId}`);
    res.json({ status: "success", message: "Produk berhasil dihapus." });
  } catch (error: unknown) {
    const code = typeof error === "object" && error !== null && "code" in error ? (error as { code?: string }).code : undefined;
    if (code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(400).json(fail("Produk sudah memiliki riwayat pesanan sehingga tidak dapat dihapus. Silakan nonaktifkan saja."));
    }
    galatServer(res, error);
  }
}