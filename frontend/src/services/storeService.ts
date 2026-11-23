import { alamatFoto } from "@/lib/media";
import { metodeBayar } from "@/lib/paymentMethods";
import type { KelompokMetodeBayar, Toko } from "@/types";
import { authRequest } from "./serverApi";

const inisial = (nama: string) =>
  nama
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((k) => k[0].toUpperCase())
    .join("");

export const storeService = {
  async getProfile(): Promise<Toko> {
    const res = await authRequest<{ data: { nama: string; pemilik: string; lokasi: string; telepon: string | null; deskripsi: string | null; jam_buka: string; jam_tutup: string; foto: string | null } }>("/store");
    const { nama, pemilik, lokasi, telepon, deskripsi, jam_buka, jam_tutup, foto } = res.data;
    return { nama, pemilik, lokasi, telepon: telepon ?? "", deskripsi: deskripsi ?? "", jamBuka: jam_buka, jamTutup: jam_tutup, inisial: inisial(nama), jam: `${jam_buka.replace(":", ".")}–${jam_tutup.replace(":", ".")} WIB`, foto: alamatFoto(foto) };
  },

  async getPaymentMethods(): Promise<KelompokMetodeBayar[]> {
    return metodeBayar;
  },
};
