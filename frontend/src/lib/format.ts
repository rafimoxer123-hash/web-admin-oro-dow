export const rupiah = (n: number) => "Rp " + n.toLocaleString("id-ID");

export const persen = (n: number, digit = 1) => n.toFixed(digit).replace(".", ",") + "%";

const ZONA = "Asia/Jakarta";

/** "7 Okt 2026" (zona WIB) dari tanggal ISO. */
export const tanggalPendek = (iso: string) => new Intl.DateTimeFormat("id-ID", { timeZone: ZONA, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

/** "7 Okt 2026, 10.42" (zona WIB) dari tanggal ISO. */
export const tanggalWaktu = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: ZONA, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)).replace(/\./g, ".");
