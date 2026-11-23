const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" (zona waktu server), dipakai sebagai kunci pencocokan hari. */
export const kunci = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Awal hari sebagai teks "YYYY-MM-DD 00:00:00", format batas rentang pada kueri. */
export const awalHari = (d: Date) => `${kunci(d)} 00:00:00`;

/** Awal bulan sebagai teks "YYYY-MM-01 00:00:00". */
export const awalBulan = (tahun: number, bulan: number) => `${tahun}-${pad(bulan)}-01 00:00:00`;

export const tambahHari = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
