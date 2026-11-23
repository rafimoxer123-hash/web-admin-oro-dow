import type { Request, Response } from "express";
import { UserModel } from "../models/userModel";
import { galatServer } from "./helpers";

// Backend hanya menyediakan API; halaman utama sekadar penunjuk agar tidak muncul "Cannot GET /"
export function beranda(_req: Request, res: Response) {
  res.json({ status: "OK", message: "API Pasar Oro-Oro Dowo berjalan. Tampilan aplikasi ada di http://localhost:3000", health: "/api/health" });
}

// Endpoint untuk test koneksi
export function cekKesehatan(_req: Request, res: Response) {
  res.json({ status: "OK", message: "Backend Berjalan" });
}

// Daftar pengguna (khusus pengelola)
export async function daftarPengguna(_req: Request, res: Response) {
  try {
    res.json({ status: "success", data: await UserModel.semuaRingkas() });
  } catch (error) {
    galatServer(res, error);
  }
}
