import type { Request, Response } from "express";
import { TokoModel } from "../models/tokoModel";
import { catatAudit } from "../services/audit";
import { urlFotoPublik } from "../config";
import { buatIzinUnggah, hapusFoto, penyimpananCloudAktif, terimaFoto } from "../services/penyimpanan";
import { validateInfoToko } from "../validators";
import { fail, galatServer, tokoDari } from "./helpers";

// GET /api/store  → profil toko milik pengguna yang login
export async function profil(req: Request, res: Response) {
  try {
    const toko = await TokoModel.profil(tokoDari(req));
    if (!toko) return res.status(404).json(fail("Toko tidak ditemukan."));
    res.json({ status: "success", data: { ...toko, foto: urlFotoPublik(toko.foto) } });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/store/photo/presign  { tipe, ukuran }  → izin unggah langsung ke cloud storage (presigned URL, 60 detik).
// mode "lokal" = penyimpanan cloud belum dikonfigurasi; klien memakai jalur base64 lama.
export async function izinUnggahFoto(req: Request, res: Response) {
  const tokoId = req.user!.tokoId;
  if (!tokoId) return res.status(404).json(fail("Toko tidak ditemukan."));
  if (!penyimpananCloudAktif()) return res.json({ status: "success", data: { mode: "lokal" } });

  try {
    const izin = await buatIzinUnggah(tokoId, req.body?.tipe, req.body?.ukuran);
    if (!izin.ok) return res.status(izin.status).json(fail(izin.message));
    res.json({ status: "success", data: { mode: "cloud", key: izin.key, url: izin.url, headers: izin.headers, berlakuDetik: izin.berlakuDetik } });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/store/photo  { "key": "foto/…" } (sudah diunggah ke cloud) atau { "data": "<base64>" } (lokal)
// → mengganti foto toko (JPG/PNG, maks. 2 MB)
export async function ubahFoto(req: Request, res: Response) {
  const tokoId = req.user!.tokoId;
  if (!tokoId) return res.status(404).json(fail("Toko tidak ditemukan."));

  try {
    const toko = await TokoModel.profil(tokoId);
    if (!toko) return res.status(404).json(fail("Toko tidak ditemukan."));

    const hasil = await terimaFoto(tokoId, `toko-${tokoId}`, { key: req.body?.key, base64: req.body?.data });
    if (!hasil.ok) return res.status(hasil.status).json(fail(hasil.message));

    try {
      await TokoModel.ubahFoto(tokoId, hasil.alamat);
    } catch (error) {
      await hapusFoto(hasil.alamat, tokoId, `toko-${tokoId}`); // jangan tinggalkan objek yatim bila penyimpanan database gagal
      throw error;
    }
    await hapusFoto(toko.foto, tokoId, `toko-${tokoId}`);

    await catatAudit(req.user!.id, "ubah_foto_toko", "toko", tokoId);
    res.json({ status: "success", data: { foto: urlFotoPublik(hasil.alamat) } });
  } catch (error) {
    galatServer(res, error);
  }
}

// PATCH /api/store/info  { telepon, deskripsi?, jamBuka, jamTutup }  → identitas toko yang tampil bagi pembeli
export async function ubahInfo(req: Request, res: Response) {
  const tokoId = req.user!.tokoId;
  if (!tokoId) return res.status(404).json(fail("Toko tidak ditemukan."));
  const v = validateInfoToko(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));

  try {
    await TokoModel.ubahIdentitas(tokoId, v.data);
    await catatAudit(req.user!.id, "ubah_identitas_toko", "toko", tokoId);
    res.json({ status: "success", data: v.data });
  } catch (error) {
    galatServer(res, error);
  }
}
