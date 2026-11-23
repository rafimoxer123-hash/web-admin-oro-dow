const ZONA = "Asia/Jakarta";
export const NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

const kunciFormat = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" });

/** Tanggal (zona WIB) dalam bentuk "YYYY-MM-DD", dipakai sebagai kunci pencocokan tanggal. */
export const kunciTanggal = (d: Date) => kunciFormat.format(d);

export const hariIniKunci = () => kunciTanggal(new Date());

/** "2026-11-06" → "6 November 2026" */
export function labelTanggal(kunci: string) {
  const [y, m, d] = kunci.split("-").map(Number);
  return `${d} ${NAMA_BULAN[m - 1]} ${y}`;
}
