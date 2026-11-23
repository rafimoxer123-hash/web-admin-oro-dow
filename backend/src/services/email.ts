import nodemailer, { type Transporter } from "nodemailer";

// Pengiriman email lewat SMTP. Pengaturan dibaca dari .env (lihat .env.example); kata sandi tidak pernah dicetak.

export const emailAktif = () => Boolean(process.env.SMTP_HOST?.trim());

export class EmailTidakTersedia extends Error {}

let transport: Transporter | null = null;
const ambilTransport = () => {
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 465),
    secure: Number(process.env.SMTP_PORT ?? 465) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return transport;
};

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Mengirim kode verifikasi ke email pembeli.
 * @returns "email" bila terkirim lewat SMTP, "log" bila SMTP belum diatur dan kode dicetak di terminal (hanya di luar production).
 */
export async function kirimKodeVerifikasi(email: string, nama: string, kode: string, menitBerlaku: number, tujuan: "verifikasi" | "reset" = "verifikasi"): Promise<"email" | "log"> {
  const reset = tujuan === "reset";
  const judul = reset ? "Kode atur ulang kata sandi" : "Kode verifikasi";
  const kalimat = reset ? "Gunakan kode berikut untuk mengatur ulang kata sandi akun Anda" : "Gunakan kode berikut untuk memverifikasi akun Anda";
  const abaikan = reset ? "Jika Anda tidak meminta atur ulang kata sandi, abaikan email ini; kata sandi Anda tidak berubah." : "Jika Anda tidak mendaftar, abaikan email ini.";
  if (!emailAktif()) {
    if (process.env.NODE_ENV === "production") throw new EmailTidakTersedia("Layanan email belum dikonfigurasi.");
    console.log(`[${reset ? "RESET SANDI" : "VERIFIKASI"}] SMTP belum diatur. Kode untuk ${email}: ${kode} (berlaku ${menitBerlaku} menit)`);
    return "log";
  }

  const dari = process.env.SMTP_FROM?.trim() || process.env.SMTP_USER || "no-reply@pasaroroorodowo.id";
  await ambilTransport().sendMail({
    from: dari,
    to: email,
    subject: `${judul} Pasar Oro-Oro Dowo: ${kode}`,
    text: `Halo ${nama},\n\n${kalimat} Pasar Oro-Oro Dowo: ${kode}\n\nKode berlaku ${menitBerlaku} menit. Jangan bagikan kode ini kepada siapa pun, termasuk pihak yang mengaku dari pasar.\n\n${abaikan}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;color:#1e232a">
  <h2 style="color:#16392a;margin-bottom:4px">Pasar Oro-Oro Dowo</h2>
  <p>Halo ${esc(nama)}. ${kalimat}:</p>
  <p style="font-size:34px;letter-spacing:10px;font-weight:700;background:#f9f8f3;border:1px solid #e5e2d9;border-radius:10px;padding:14px;text-align:center">${kode}</p>
  <p style="font-size:13px;color:#57534e">Kode berlaku ${menitBerlaku} menit. Jangan bagikan kode ini kepada siapa pun.</p>
  <p style="font-size:12px;color:#78716c">${abaikan}</p>
</div>`,
  });
  return "email";
}
