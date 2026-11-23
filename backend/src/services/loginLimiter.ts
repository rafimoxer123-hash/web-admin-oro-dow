// Pembatas percobaan login (di memori): mencegah tebak kata sandi berulang pada satu email dari satu alamat.
// Dikosongkan bila server dihidupkan ulang; cukup untuk satu proses, bukan pengganti pembatas di tingkat jaringan.

const BATAS = 5;
const JENDELA_MS = 15 * 60 * 1000;

interface Catatan {
  gagal: number;
  habis: number;
}

const catatan = new Map<string, Catatan>();

const kunci = (ip: string | undefined, email: string) => `${ip ?? "?"}|${email}`;

/** Sisa menit blokir bila kunci sedang diblokir; 0 bila boleh mencoba. */
export function menitBlokir(ip: string | undefined, email: string): number {
  const c = catatan.get(kunci(ip, email));
  if (!c) return 0;
  if (Date.now() > c.habis) {
    catatan.delete(kunci(ip, email));
    return 0;
  }
  return c.gagal >= BATAS ? Math.ceil((c.habis - Date.now()) / 60000) : 0;
}

export function catatGagal(ip: string | undefined, email: string) {
  const k = kunci(ip, email);
  const c = catatan.get(k);
  if (!c || Date.now() > c.habis) catatan.set(k, { gagal: 1, habis: Date.now() + JENDELA_MS });
  else c.gagal += 1;
}

export function bersihkan(ip: string | undefined, email: string) {
  catatan.delete(kunci(ip, email));
}
