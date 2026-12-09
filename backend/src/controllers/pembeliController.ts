import bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { ONGKIR } from "../config";
import { jwtSecret, PERAN_PEMBELI } from "../middleware/auth";
import { GalatPesanan, PesananModel } from "../models/pesananModel";
import { VerifikasiEmailModel } from "../models/verifikasiEmailModel";
import { akunDariProfilGoogle } from "../services/akunGoogle";
import { EmailTidakTersedia } from "../services/email";
import { GalatGoogle, verifikasiTokenGoogle } from "../services/google";
import { buatDanKirimKode, GalatVerifikasi, MENIT_BERLAKU, periksaKode } from "../services/kodeVerifikasi";
import { pengirimanPembeli } from "../services/kurir";
import { UserModel } from "../models/userModel";
import { catatAudit } from "../services/audit";
import { bersihkan, catatGagal, menitBlokir } from "../services/loginLimiter";
import { batalkanPesanan, segarkanPembayaran } from "../services/pembayaran";
import type { AuthUser } from "../types";
import { validateEmailSaja, validateKodePesanan, validateLogin, validatePesananBaru, validateRegisterPembeli, validateResetSandi, validateTokenGoogle, validateVerifikasiEmail } from "../validators";
import { fail, galatServer } from "./helpers";
import { balasGalatPembayaran } from "./paymentController";

// Endpoint untuk pembeli (aplikasi mobile): akun, dan pesanan miliknya sendiri.
// Token pembeli hanya berlaku di sini; token pedagang/pengelola tidak (lihat middleware/auth.ts).

const BATAS_PESANAN_PER_JAM = 20;

function buatToken(user: { id: number; nama: string; auth_version: number }) {
  const payload: AuthUser & { nama: string; authVersion: number } = {
    id: user.id,
    role: PERAN_PEMBELI,
    tokoId: null,
    nama: user.nama,
    authVersion: user.auth_version,
  };
  return jwt.sign(payload, jwtSecret(), { expiresIn: "7d" });
}

export async function logout(req: Request, res: Response) {
  try {
    await UserModel.revokeSessions(req.user!.id);
    return res.json({ status: "success" });
  } catch (error) {
    return galatServer(res, error);
  }
}

// POST /api/buyer/register  { nama, email, telepon, password }
// Akun dibuat berstatus "menunggu" dan kode 6 digit dikirim ke email; akun aktif setelah POST /api/buyer/verify.
export async function daftar(req: Request, res: Response) {
  const v = validateRegisterPembeli(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  const { nama, email, telepon, password } = v.data;

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const ada = await UserModel.cariByEmail(email);
    let userId: number;
    if (ada) {
      // Hanya pendaftar pembeli yang belum verifikasi boleh mendaftar ulang (mis. salah ketik nama atau sandi)
      if (ada.role !== PERAN_PEMBELI || ada.status !== "menunggu") return res.status(409).json(fail("Email sudah terdaftar.", { email: "Email sudah terdaftar." }));
      await UserModel.perbaruiPembeliBelumVerifikasi(ada.id, { nama, telepon, passwordHash });
      userId = ada.id;
    } else {
      userId = await UserModel.buatPembeli({ nama, email, telepon, passwordHash });
    }

    const mode = await kirimKode(userId, email, nama, res);
    if (!mode) return; // balasan galat sudah dikirim
    res.status(201).json({ status: "success", data: { perluVerifikasi: true, email, mode, menitBerlaku: MENIT_BERLAKU } });
  } catch (error) {
    if ((error as { code?: string }).code === "ER_DUP_ENTRY") return res.status(409).json(fail("Email sudah terdaftar.", { email: "Email sudah terdaftar." }));
    galatServer(res, error);
  }
}

/** Mengirim kode; bila gagal membalas galat yang ramah dan mengembalikan null. */
async function kirimKode(userId: number, email: string, nama: string, res: Response, tujuan: "verifikasi" | "reset" = "verifikasi"): Promise<"email" | "log" | null> {
  try {
    return await buatDanKirimKode(userId, email, nama, tujuan);
  } catch (error) {
    if (error instanceof GalatVerifikasi) {
      res.status(error.status).json(fail(error.message));
    } else if (error instanceof EmailTidakTersedia) {
      res.status(503).json(fail("Layanan email sedang tidak tersedia. Hubungi pengelola pasar."));
    } else {
      console.error("Gagal mengirim email verifikasi:", (error as Error).message);
      res.status(502).json(fail("Email verifikasi gagal dikirim. Periksa alamat email, lalu coba kirim ulang."));
    }
    return null;
  }
}

// POST /api/buyer/verify  { email, kode }  → mengaktifkan akun dan langsung masuk
export async function verifikasi(req: Request, res: Response) {
  const v = validateVerifikasiEmail(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  const { email, kode } = v.data;

  try {
    const user = await UserModel.cariByEmail(email);
    // Pesan sama untuk email tak dikenal dan bukan pembeli, agar tidak membocorkan akun
    if (!user || user.role !== PERAN_PEMBELI) return res.status(400).json(fail("Kode salah atau kedaluwarsa."));
    if (user.status === "aktif") return res.status(409).json(fail("Akun sudah terverifikasi. Silakan masuk."));
    if (user.status !== "menunggu") return res.status(403).json(fail("Akun Anda tidak aktif. Hubungi pengelola pasar."));

    try {
      await periksaKode(user.id, kode);
    } catch (error) {
      if (error instanceof GalatVerifikasi) return res.status(error.status).json(fail(error.message, { kode: error.message }));
      throw error;
    }

    await UserModel.aktifkanPembeli(user.id);
    await VerifikasiEmailModel.hapus(user.id);
    await catatAudit(user.id, "verifikasi_email", "users", user.id);

    const profil = await UserModel.profilPembeli(user.id);
    res.json({ status: "success", data: { token: buatToken(user), user: { id: user.id, nama: user.nama, email: user.email, telepon: profil?.telepon ?? null } } });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/buyer/resend  { email }  → kirim ulang kode (jeda 60 detik, maks. 5 kali per jam)
export async function kirimUlang(req: Request, res: Response) {
  const v = validateEmailSaja(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));

  try {
    const user = await UserModel.cariByEmail(v.data.email);
    // Jawaban sama bila akun tidak ada atau sudah aktif, agar email yang terdaftar tidak bisa ditebak
    if (user && user.role === PERAN_PEMBELI && user.status === "menunggu") {
      const mode = await kirimKode(user.id, user.email, user.nama, res);
      if (!mode) return;
      return res.json({ status: "success", data: { mode, menitBerlaku: MENIT_BERLAKU } });
    }
    res.json({ status: "success", data: { mode: "email", menitBerlaku: MENIT_BERLAKU } });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/buyer/login  { email, password }
export async function masuk(req: Request, res: Response) {
  const v = validateLogin(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  const { email, password } = v.data;

  const sisaMenit = menitBlokir(req.ip, email);
  if (sisaMenit > 0) return res.status(429).json(fail(`Terlalu banyak percobaan gagal. Coba lagi dalam ${sisaMenit} menit.`));

  try {
    const user = await UserModel.cariByEmail(email);
    // Akun yang dibuat lewat Google tidak punya kata sandi: arahkan ke tombol Google (sandi benar-benar tidak ada, bukan salah)
    if (user && user.role === PERAN_PEMBELI && !user.password_hash && user.google_sub) {
      return res.status(401).json(fail("Akun ini dibuat dengan Google. Masuk dengan tombol \"Masuk dengan Google\", atau atur kata sandi lewat Lupa Kata Sandi."));
    }
    // Pesan sama untuk email salah, sandi salah, dan akun yang bukan pembeli, agar tidak membocorkan akun yang terdaftar
    if (!user?.password_hash || user.role !== PERAN_PEMBELI || !(await bcrypt.compare(password, user.password_hash))) {
      catatGagal(req.ip, email);
      return res.status(401).json(fail("Email atau kata sandi salah."));
    }
    bersihkan(req.ip, email);
    if (user.status === "menunggu") {
      // Sandi benar tetapi email belum diverifikasi: aplikasi mengarahkan ke halaman kode
      return res.status(403).json({ ...fail("Email Anda belum diverifikasi. Masukkan kode yang dikirim ke email."), perluVerifikasi: true, email: user.email });
    }
    if (user.status !== "aktif") return res.status(403).json(fail("Akun Anda tidak aktif. Hubungi pengelola pasar."));

    const profil = await UserModel.profilPembeli(user.id);
    res.json({ status: "success", data: { token: buatToken(user), user: { id: user.id, nama: user.nama, email: user.email, telepon: profil?.telepon ?? null } } });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/buyer/forgot  { email }  → kode atur ulang kata sandi dikirim ke email akun pembeli yang aktif.
// Alasan penolakan dijelaskan apa adanya (email belum terdaftar, akun pedagang, belum verifikasi): pendaftaran sudah
// memberi tahu bila email terpakai, jadi menyembunyikannya di sini hanya membuat pengguna bingung mengapa email tidak datang.
export async function lupaSandi(req: Request, res: Response) {
  const v = validateEmailSaja(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));

  try {
    const user = await UserModel.cariByEmail(v.data.email);
    if (!user) return res.status(404).json(fail("Email ini belum terdaftar. Daftar akun pembeli baru terlebih dahulu."));
    if (user.role !== PERAN_PEMBELI) {
      return res.status(409).json(fail("Email ini terdaftar sebagai akun pedagang atau pengelola, bukan akun pembeli. Kata sandi akun itu diatur lewat pengelola pasar."));
    }
    if (user.status === "menunggu") {
      return res.status(409).json({ ...fail("Email ini belum diverifikasi. Selesaikan dulu verifikasi dengan kode dari pendaftaran."), perluVerifikasi: true, email: user.email });
    }
    if (user.status !== "aktif") return res.status(403).json(fail("Akun ini tidak aktif. Hubungi pengelola pasar."));

    const mode = await kirimKode(user.id, user.email, user.nama, res, "reset");
    if (!mode) return; // balasan galat sudah dikirim
    res.json({ status: "success", message: "Kode atur ulang kata sandi sudah dikirim ke email.", data: { mode, menitBerlaku: MENIT_BERLAKU } });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/buyer/reset  { email, kode, password }  → mengganti kata sandi bila kode benar
export async function aturUlangSandi(req: Request, res: Response) {
  const v = validateResetSandi(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  const { email, kode, password } = v.data;

  try {
    const user = await UserModel.cariByEmail(email);
    if (!user || user.role !== PERAN_PEMBELI || user.status !== "aktif") return res.status(400).json(fail("Kode salah atau kedaluwarsa."));

    try {
      await periksaKode(user.id, kode);
    } catch (error) {
      if (error instanceof GalatVerifikasi) return res.status(error.status).json(fail(error.message, { kode: error.message }));
      throw error;
    }

    await UserModel.ubahPasswordPembeli(user.id, await bcrypt.hash(password, 10));
    await VerifikasiEmailModel.hapus(user.id);
    bersihkan(req.ip, email); // pembatas login dibuka agar bisa langsung masuk dengan sandi baru
    await catatAudit(user.id, "atur_ulang_sandi", "users", user.id);
    res.json({ status: "success", message: "Kata sandi berhasil diubah. Silakan masuk." });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/buyer/google  { idToken }  → masuk (atau mendaftar) dengan akun Google
export async function masukGoogle(req: Request, res: Response) {
  const v = validateTokenGoogle(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));

  try {
    const profil = await verifikasiTokenGoogle(v.data.idToken);
    const baru = !(await UserModel.cariByGoogleSub(profil.sub)) && !(await UserModel.cariByEmail(profil.email));
    const user = await akunDariProfilGoogle(profil);
    if (baru) await catatAudit(user.id, "daftar_google", "users", user.id);

    const detail = await UserModel.profilPembeli(user.id);
    res.json({ status: "success", data: { token: buatToken(user), user: { id: user.id, nama: user.nama, email: user.email, telepon: detail?.telepon ?? null }, baru } });
  } catch (error) {
    if (error instanceof GalatGoogle) return res.status(error.status).json(fail(error.message));
    galatServer(res, error);
  }
}

// GET /api/buyer/me
export async function saya(req: Request, res: Response) {
  try {
    const profil = await UserModel.profilPembeli(req.user!.id);
    if (!profil) return res.status(401).json(fail("Akun tidak ditemukan. Silakan masuk lagi."));
    res.json({ status: "success", data: profil });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/buyer/orders  { items: [{ produkId, qty }], metode, alamat, catatan? }
// Harga dan nama dihitung dari database; klien hanya menyebut produk dan jumlahnya.
export async function buatPesanan(req: Request, res: Response) {
  const v = validatePesananBaru(req.body);
  if (!v.ok) return res.status(400).json(fail(v.message, v.errors));
  const { id: pembeliId } = req.user!;

  try {
    if ((await PesananModel.jumlahTerakhir(pembeliId, 60)) >= BATAS_PESANAN_PER_JAM) {
      return res.status(429).json(fail("Terlalu banyak pesanan dalam satu jam. Coba lagi nanti."));
    }
    const profil = await UserModel.profilPembeli(pembeliId);
    if (!profil) return res.status(401).json(fail("Akun tidak ditemukan. Silakan masuk lagi."));

    const kode = await PesananModel.buat({ pembeliId, pembeliNama: profil.nama, ...v.data, ongkir: ONGKIR });
    await catatAudit(pembeliId, "buat_pesanan", "pesanan", null, `${kode} · ${v.data.metode}`);

    const [pesanan] = await PesananModel.milikPembeli(pembeliId, kode);
    res.status(201).json({ status: "success", data: pesanan });
  } catch (error) {
    if (error instanceof GalatPesanan) return res.status(409).json(fail(error.message));
    galatServer(res, error);
  }
}

// GET /api/buyer/orders
export async function daftarPesanan(req: Request, res: Response) {
  try {
    res.json({ status: "success", data: await PesananModel.milikPembeli(req.user!.id) });
  } catch (error) {
    galatServer(res, error);
  }
}

// GET /api/buyer/orders/:kode  → termasuk `pengiriman`: kurir terbaru (GoSend/GrabExpress) atau null
export async function detailPesanan(req: Request, res: Response) {
  const vKode = validateKodePesanan(req.params.kode);
  if (!vKode.ok) return res.status(400).json(fail(vKode.message));
  try {
    const id = await PesananModel.idMilikPembeli(vKode.data, req.user!.id);
    if (!id) return res.status(404).json(fail("Pesanan tidak ditemukan."));
    // Status bayar ditanyakan ke Midtrans (paling cepat tiap 15 detik) dan batas bayar diperiksa; galatnya hanya dicatat
    await segarkanPembayaran(id, 15_000);
    const [pesanan] = await PesananModel.milikPembeli(req.user!.id, vKode.data);
    if (!pesanan) return res.status(404).json(fail("Pesanan tidak ditemukan."));
    const pengiriman = await pengirimanPembeli(req.user!.id, vKode.data);
    res.json({ status: "success", data: { ...pesanan, pengiriman } });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/buyer/orders/:kode/cancel  → pembeli membatalkan pesanannya yang masih Baru dan belum dibayar
// (sesi Midtrans yang masih terbuka ikut dibatalkan, stok dikembalikan)
export async function batalPesanan(req: Request, res: Response) {
  const vKode = validateKodePesanan(req.params.kode);
  if (!vKode.ok) return res.status(400).json(fail(vKode.message));
  try {
    const id = await PesananModel.idMilikPembeli(vKode.data, req.user!.id);
    if (!id) return res.status(404).json(fail("Pesanan tidak ditemukan."));
    await batalkanPesanan(id, "pembeli");
    await catatAudit(req.user!.id, "batal_pesanan_pembeli", "pesanan", id, vKode.data);
    const [pesanan] = await PesananModel.milikPembeli(req.user!.id, vKode.data);
    res.json({ status: "success", data: pesanan });
  } catch (error) {
    balasGalatPembayaran(res, error);
  }
}
