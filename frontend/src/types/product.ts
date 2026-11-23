export type KategoriProduk = "Makanan utama" | "Lauk & pendamping" | "Minuman" | "Jajanan pasar";
export type TabProduk = "Semua" | KategoriProduk;

export interface Produk {
  id: number;
  nama: string;
  kategori: KategoriProduk;
  harga: number;
  stok: number;
  aktif: boolean;
  /** null bila produk tidak punya foto */
  foto: string | null;
}

export interface StatistikProduk {
  total: number;
  aktif: number;
  habis: number;
  menipis: number;
  /** Jumlah produk per kategori pada seluruh etalase (bukan hanya halaman ini). */
  perKategori: Record<TabProduk, number>;
}

export interface ProdukFavorit {
  nama: string;
  porsi: number;
  total: number;
  foto: string | null;
}

/** Rentang harga wajar di pasar untuk satu jenis produk (dari backend). */
export interface AcuanHarga {
  min: number;
  maks: number;
  /** Jenis yang dipakai sebagai acuan: nama produk (mis. "es jeruk") atau nama kategori */
  untuk: string;
  dasar: "produk" | "kategori";
}
