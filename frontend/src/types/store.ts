export interface Toko {
  nama: string;
  pemilik: string;
  lokasi: string;
  inisial: string;
  jam: string;
  /** Nomor WhatsApp/telepon toko seperti yang diisi pedagang; string kosong bila belum ada */
  telepon: string;
  /** Deskripsi singkat toko untuk pembeli; string kosong bila belum diisi */
  deskripsi: string;
  /** "HH:MM" */
  jamBuka: string;
  jamTutup: string;
  /** URL lengkap foto toko; null bila belum pernah diunggah */
  foto: string | null;
}
