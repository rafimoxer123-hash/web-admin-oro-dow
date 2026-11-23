import { OAuth2Client } from "google-auth-library";

// Verifikasi ID token Google. Token dikirim aplikasi setelah pengguna memilih akun Google; backend memeriksa tanda tangan,
// masa berlaku, dan audience (client ID kita) langsung ke Google, sehingga klien tidak bisa memalsukan identitas.

export interface ProfilGoogle {
  /** Identitas Google yang tetap untuk akun ini */
  sub: string;
  email: string;
  emailTerverifikasi: boolean;
  nama: string;
}

/** Galat yang aman ditampilkan ke pengguna. */
export class GalatGoogle extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** Daftar client ID yang diterima (dipisah koma di GOOGLE_CLIENT_ID). */
export const clientIdGoogle = () =>
  (process.env.GOOGLE_CLIENT_ID ?? "")
    .split(",")
    .map((s) => s.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);

export const googleAktif = () => clientIdGoogle().length > 0;

let klien: OAuth2Client | null = null;

export async function verifikasiTokenGoogle(idToken: string): Promise<ProfilGoogle> {
  const audience = clientIdGoogle();
  if (audience.length === 0) throw new GalatGoogle("Masuk dengan Google belum dikonfigurasi di server.", 503);

  klien ??= new OAuth2Client();
  try {
    const tiket = await klien.verifyIdToken({ idToken, audience });
    const p = tiket.getPayload();
    if (!p?.sub || !p.email) throw new GalatGoogle("Akun Google tidak memberikan email.");
    return { sub: p.sub, email: p.email.toLowerCase(), emailTerverifikasi: p.email_verified === true, nama: (p.name ?? p.email.split("@")[0]).slice(0, 100) };
  } catch (error) {
    if (error instanceof GalatGoogle) throw error;
    console.error("Verifikasi token Google gagal:", (error as Error).message);
    throw new GalatGoogle("Token Google tidak valid atau sudah kedaluwarsa. Coba masuk lagi.", 401);
  }
}
