export type KategoriBayar = "E-Wallet / Instant" | "Transfer Bank (Virtual Account)" | "Tunai (COD)";

export interface MetodeBayar {
  id: string;
  nama: string;
  singkat: string;
  deskripsi: string;
  aktif: boolean;
}

export interface KelompokMetodeBayar {
  kategori: KategoriBayar;
  ringkas: string;
  metode: MetodeBayar[];
}

export interface PendapatanKategori {
  kategori: KategoriBayar;
  jumlah: number;
}
