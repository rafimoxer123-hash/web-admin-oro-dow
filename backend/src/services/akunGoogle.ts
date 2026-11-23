import { PERAN_PEMBELI } from "../middleware/auth";
import { UserModel } from "../models/userModel";
import type { UserRow } from "../types";
import { GalatGoogle, type ProfilGoogle } from "./google";

/**
 * Menentukan akun pembeli untuk sebuah profil Google yang sudah diverifikasi:
 *  - sudah pernah masuk dengan Google -> akun itu;
 *  - email cocok dengan akun pembeli -> akun itu ditautkan ke Google (dan diaktifkan bila masih menunggu verifikasi);
 *  - email belum terdaftar -> akun pembeli baru yang langsung aktif;
 *  - email milik pedagang/pengelola -> ditolak (satu email hanya untuk satu akun).
 */
export async function akunDariProfilGoogle(p: ProfilGoogle): Promise<UserRow> {
  if (!p.emailTerverifikasi) throw new GalatGoogle("Email akun Google ini belum terverifikasi oleh Google.", 403);

  let user = await UserModel.cariByGoogleSub(p.sub);
  if (!user) {
    const ada = await UserModel.cariByEmail(p.email);
    if (ada) {
      if (ada.role !== PERAN_PEMBELI) {
        throw new GalatGoogle("Email ini terdaftar sebagai akun pedagang atau pengelola, bukan akun pembeli. Gunakan akun Google dengan email lain.", 409);
      }
      if (ada.status === "ditangguhkan") throw new GalatGoogle("Akun Anda ditangguhkan. Hubungi pengelola pasar.", 403);
      // Akun yang dibuat dengan kata sandi tidak boleh diambil alih oleh akun Google lain: sub harus cocok bila sudah tertaut
      if (ada.google_sub && ada.google_sub !== p.sub) throw new GalatGoogle("Email ini sudah tertaut ke akun Google lain.", 409);
      await UserModel.tautkanGoogle(ada.id, p.sub);
      user = (await UserModel.cariByGoogleSub(p.sub)) ?? ada;
    } else {
      const id = await UserModel.buatPembeliGoogle({ nama: p.nama, email: p.email, googleSub: p.sub });
      user = (await UserModel.cariByGoogleSub(p.sub)) as UserRow;
      if (!user) throw new Error(`Akun Google baru (id ${id}) tidak ditemukan setelah dibuat.`);
    }
  }

  if (user.role !== PERAN_PEMBELI) throw new GalatGoogle("Akun ini bukan akun pembeli.", 403);
  if (user.status === "ditangguhkan") throw new GalatGoogle("Akun Anda ditangguhkan. Hubungi pengelola pasar.", 403);
  return user;
}
