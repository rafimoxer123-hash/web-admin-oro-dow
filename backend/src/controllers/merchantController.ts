import type { Request, Response } from "express";
import { UserModel } from "../models/userModel";
import { catatAudit } from "../services/audit";
import { fail, galatServer } from "./helpers";

// GET /api/merchants  → semua pedagang/toko yang terdaftar (khusus pengelola pasar)
export async function daftar(_req: Request, res: Response) {
  try {
    const rows = await UserModel.daftarPedagang();
    res.json({
      status: "success",
      data: rows.map((r) => ({ id: r.id, toko: r.toko, pemilik: r.pemilik, lapak: r.lapak, telepon: r.telepon, email: r.email, status: r.status, terdaftarPada: r.dibuat_pada.toISOString(), jumlahProduk: Number(r.produk), jumlahPesanan: Number(r.pesanan) })),
    });
  } catch (error) {
    galatServer(res, error);
  }
}

// PATCH /api/merchants/:id/status  { "status": "aktif" | "menunggu" }  → verifikasi / nonaktifkan akun pedagang
export async function ubahStatus(req: Request, res: Response) {
  const id = Number(req.params.id);
  const { status } = req.body ?? {};
  if (!Number.isInteger(id) || id < 1) return res.status(400).json(fail("ID pedagang tidak valid."));
  if (status !== "aktif" && status !== "menunggu") return res.status(400).json(fail("Status harus aktif atau menunggu."));

  try {
    if (!(await UserModel.ubahStatusPedagang(id, status))) return res.status(404).json(fail("Pedagang tidak ditemukan."));
    await catatAudit(req.user!.id, status === "aktif" ? "verifikasi_pedagang" : "nonaktifkan_pedagang", "users", id);
    res.json({ status: "success", data: { id, status } });
  } catch (error) {
    galatServer(res, error);
  }
}
