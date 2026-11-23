import bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { emailPengelola, DOMAIN_PENGELOLA, PERAN_STAF } from "../config";
import { jwtSecret } from "../middleware/auth";
import { UserModel } from "../models/userModel";
import type { AuthUser } from "../types";
import { bersihkan, catatGagal, menitBlokir } from "../services/loginLimiter";
import { validateLogin, validateRegister } from "../validators";
import { fail, galatServer } from "./helpers";

const TOKEN_TTL = "7d";

// POST /api/auth/login  { email, password, portal?: "pedagang" | "pengelola" }
// Portal pedagang dan Portal Pengelola terpisah: staf (admin/super admin) hanya masuk lewat Portal Pengelola
// dengan email resmi, dan pedagang tidak bisa masuk lewat Portal Pengelola.
export async function login(req: Request, res: Response) {
  const v = validateLogin(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  const { email, password } = v.data;
  const portal = req.body?.portal === "pengelola" ? "pengelola" : "pedagang";

  if (portal === "pengelola" && !emailPengelola(email)) {
    return res.status(400).json(fail(`Gunakan email resmi pengelola (@${DOMAIN_PENGELOLA}).`, { email: `Gunakan email resmi pengelola (@${DOMAIN_PENGELOLA}).` }));
  }
  const sisaMenit = menitBlokir(req.ip, email);
  if (sisaMenit > 0) return res.status(429).json(fail(`Terlalu banyak percobaan gagal. Coba lagi dalam ${sisaMenit} menit.`));

  try {
    const user = await UserModel.cariByEmail(email);

    // Pesan sama untuk email salah / sandi salah agar tidak membocorkan email yang terdaftar
    if (!user?.password_hash || !(await bcrypt.compare(password, user.password_hash))) {
      catatGagal(req.ip, email);
      return res.status(401).json(fail("Email atau kata sandi salah."));
    }
    bersihkan(req.ip, email);

    // Sandi benar, tetapi akun dibuka di portal yang salah
    if (user.role === "pembeli") return res.status(403).json(fail("Akun pembeli masuk lewat aplikasi mobile Pasar Oro-Oro Dowo."));
    const staf = (PERAN_STAF as readonly string[]).includes(user.role);
    if (portal === "pengelola" && !staf) return res.status(403).json(fail("Akun ini bukan akun pengelola. Pedagang masuk lewat halaman masuk pedagang."));
    if (portal === "pedagang" && staf) return res.status(403).json(fail("Akun pengelola masuk lewat Portal Pengelola."));
    if (user.status === "ditangguhkan") {
      return res.status(403).json(fail("Akun Anda ditangguhkan. Hubungi pengelola pasar."));
    }
    if (user.status !== "aktif") {
      return res.status(403).json(fail("Akun Anda masih menunggu verifikasi pengelola pasar."));
    }

    const payload: AuthUser & { nama: string; authVersion: number } = {
      id: user.id,
      role: user.role,
      tokoId: user.toko_id,
      nama: user.nama,
      authVersion: user.auth_version,
    };
    const token = jwt.sign(payload, jwtSecret(), { expiresIn: TOKEN_TTL });
    res.json({ status: "success", data: { token, user: { id: user.id, nama: user.nama, role: user.role, tokoId: user.toko_id } } });
  } catch (error) {
    galatServer(res, error);
  }
}

export async function logout(req: Request, res: Response) {
  try {
    await UserModel.revokeSessions(req.user!.id);
    return res.json({ status: "success" });
  } catch (error) {
    return galatServer(res, error);
  }
}

// POST /api/auth/register
export async function register(req: Request, res: Response) {
  const v = validateRegister(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  const { toko, pemilik, lapak, email, telepon, password } = v.data;

  try {
    await UserModel.buatPedagang({ toko, pemilik, lapak, email, telepon, passwordHash: await bcrypt.hash(password, 10) });
    res.status(201).json({ status: "success", message: "Pendaftaran diterima. Menunggu verifikasi pengelola pasar." });
  } catch (error) {
    if ((error as { code?: string }).code === "ER_DUP_ENTRY") return res.status(409).json(fail("Email sudah terdaftar."));
    galatServer(res, error);
  }
}
