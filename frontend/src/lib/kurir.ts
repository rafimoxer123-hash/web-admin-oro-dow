import type { KodeKurir, TarifKurir } from "@/types";

/** Aksen warna per penyedia (tanpa logo): Gojek hijau, Grab hijau kebiruan. Kelas ditulis utuh agar terbaca Tailwind. */
export const MEREK_KURIR: Record<KodeKurir, { nama: string; singkat: string; latar: string }> = {
  gojek: { nama: "Gojek", singkat: "GO", latar: "bg-[#00AA13]" },
  grab: { nama: "Grab", singkat: "GR", latar: "bg-[#00A88F]" },
};

/** Batas panjang alasan pembatalan kurir (sama dengan validasi backend). */
export const MAKS_ALASAN_BATAL = 200;

export const kunciTarif = (t: Pick<TarifKurir, "kurir" | "layanan">) => `${t.kurir}:${t.layanan}`;

/** Tarif diurutkan dari yang termurah. */
export const urutkanTarif = (daftar: TarifKurir[]) => [...daftar].sort((a, b) => a.harga - b.harga);

const ZONA = "Asia/Jakarta";
const jam = new Intl.DateTimeFormat("id-ID", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const tanggal = new Intl.DateTimeFormat("id-ID", { timeZone: ZONA, day: "numeric", month: "short" });

/** "10.42 WIB · 2 Des" dari tanggal ISO (waktu setempat pasar). */
export function waktuKurir(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${jam.format(d)} WIB · ${tanggal.format(d)}`;
}

/** Hanya alamat http(s) yang dipakai sebagai tautan/gambar (data dari layanan luar). */
export const urlAman = (url: string | null | undefined) => (url && /^https?:\/\//i.test(url) ? url : null);

/** Nomor untuk tautan tel: (hanya angka dan "+"). */
export const tautanTelepon = (nomor: string) => `tel:${nomor.replace(/[^\d+]/g, "")}`;
