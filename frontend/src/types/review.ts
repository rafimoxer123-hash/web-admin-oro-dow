/** Ringkasan ulasan: rata-rata (null bila belum ada), jumlah, dan sebaran per bintang. */
export interface RingkasanUlasan {
  rating: number | null;
  jumlah: number;
  perBintang: Record<"1" | "2" | "3" | "4" | "5", number>;
}

/** Satu ulasan pembeli untuk sebuah toko. Kolom toko/email hanya terisi di ruang super admin. */
export interface Ulasan {
  id: number;
  pembeli: string;
  rating: number;
  komentar: string | null;
  dibuatPada: string;
  diubahPada: string;
  email?: string | null;
  pembeliId?: number;
  tokoId?: number;
  toko?: string;
}

export interface DaftarUlasan {
  ringkasan: RingkasanUlasan;
  ulasan: Ulasan[];
}
