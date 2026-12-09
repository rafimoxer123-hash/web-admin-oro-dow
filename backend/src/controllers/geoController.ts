import type { Request, Response } from "express";
import { alamatDariTitik, detailTempat, GalatMaps, saranAlamat } from "../services/googleMaps";
import { validateGeoAutocomplete, validateGeoPlace, validateGeoReverse } from "../validators";
import { fail, galatServer } from "./helpers";

// Pencarian alamat untuk aplikasi pembeli (tanpa login). Kunci Google hanya dipakai di server;
// galat dari Google dibalas sebagai pesan ramah (503 belum dikonfigurasi, 502 layanan bermasalah,
// 429 + code "GEO_DAILY_LIMIT" bila batas harian GEO_DAILY_LIMIT per endpoint sudah tercapai).

function balasGalat(res: Response, error: unknown) {
  if (!(error instanceof GalatMaps)) return galatServer(res, error);
  if (error.cobaLagiDetik) res.setHeader("Retry-After", String(error.cobaLagiDetik));
  return res.status(error.status).json({ ...fail(error.message), ...(error.kode ? { code: error.kode } : {}) });
}

// GET /api/geo/autocomplete?q=&session=&lat=&lng=  → saran alamat (maks. 5)
export async function autocomplete(req: Request, res: Response) {
  const v = validateGeoAutocomplete(req.query);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  try {
    const { q, session, lat, lng } = v.data;
    res.json({ status: "success", data: await saranAlamat(q, session, lat, lng) });
  } catch (error) {
    balasGalat(res, error);
  }
}

// GET /api/geo/place/:placeId?session=  → alamat lengkap dan koordinat tempat pilihan (name selalu "")
export async function detailPlace(req: Request, res: Response) {
  const v = validateGeoPlace(req.params.placeId, req.query);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  try {
    res.json({ status: "success", data: await detailTempat(v.data.placeId, v.data.session) });
  } catch (error) {
    balasGalat(res, error);
  }
}

// GET /api/geo/reverse?lat=&lng=  → alamat dari titik yang dipilih di peta
export async function reverse(req: Request, res: Response) {
  const v = validateGeoReverse(req.query);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  try {
    res.json({ status: "success", data: await alamatDariTitik(v.data.lat, v.data.lng) });
  } catch (error) {
    balasGalat(res, error);
  }
}
