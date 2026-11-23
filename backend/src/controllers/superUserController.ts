import type { Request, Response } from "express";
import { UserModel } from "../models/userModel";
import { catatAudit } from "../services/audit";
import { validateIdProduk, validateStatusAkun } from "../validators";
import { fail, galatServer } from "./helpers";

// GET /api/super/users  → semua akun terdaftar (pembeli, pedagang, pengelola, super admin), pendaftar terbaru lebih dulu
export async function daftar(_req: Request, res: Response) {
  try {
    const rows = await UserModel.semuaPengguna();
    res.json({ status: "success", data: rows.map((r) => ({ id: r.id, nama: r.nama, email: r.email, role: r.role, status: r.status, tokoId: r.toko_id, toko: r.toko, telepon: r.telepon, terdaftarPada: r.dibuat_pada?.toISOString() ?? null })) });
  } catch (error) {
    galatServer(res, error);
  }
}

// PATCH /api/super/users/:id/status  { "status": "aktif" | "menunggu" | "ditangguhkan" }
export async function ubahStatus(req: Request, res: Response) {
  const id = validateIdProduk(req.params.id);
  if (!id.ok) return res.status(400).json(fail("ID akun tidak valid."));
  const v = validateStatusAkun(req.body?.status);
  if (!v.ok) return res.status(400).json(fail(v.message));
  // Mencegah super admin mengunci dirinya sendiri
  if (id.data === req.user!.id) return res.status(400).json(fail("Anda tidak dapat mengubah status akun Anda sendiri."));

  try {
    if (!(await UserModel.ubahStatusAkun(id.data, v.data))) return res.status(404).json(fail("Akun tidak ditemukan atau tidak dapat diubah."));
    await catatAudit(req.user!.id, `super_status_akun_${v.data}`, "users", id.data);
    res.json({ status: "success", data: { id: id.data, status: v.data } });
  } catch (error) {
    galatServer(res, error);
  }
}
