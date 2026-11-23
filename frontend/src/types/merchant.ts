export type StatusPedagang = "menunggu" | "aktif" | "ditangguhkan";

export interface Pedagang {
  /** id akun pengguna (users.id) */
  id: number;
  toko: string;
  pemilik: string;
  lapak: string;
  telepon: string | null;
  email: string | null;
  status: StatusPedagang;
  /** ISO 8601 */
  terdaftarPada: string;
  jumlahProduk: number;
  jumlahPesanan: number;
}
