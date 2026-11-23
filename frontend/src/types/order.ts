export type StatusPesanan = "Baru" | "Diproses" | "Selesai" | "Dibatalkan";
export type FilterPesanan = "Semua" | StatusPesanan;

export interface Pesanan {
  id: string;
  pembeli: string;
  items: string;
  itemsDetail: string;
  ringkas: string;
  total: number;
  waktu: string;
  tanggal: string;
  /** "YYYY-MM-DD" (WIB), untuk memfilter per tanggal */
  tanggalKunci: string;
  /** Nama singkat metode, mis. "QRIS", "BCA VA", "COD" */
  metode: string;
  lunas: boolean;
  status: StatusPesanan;
  /** Rincian item dari backend; bila kosong, detail pesanan menguraikan dari teks `items`. */
  rincian?: ItemPesanan[];
  /** Alamat antar dari pembeli (aplikasi mobile); null untuk pesanan yang diambil di lapak */
  alamat?: string | null;
  /** Titik antar dari aplikasi mobile (bila pembeli membagikan lokasinya) */
  alamatLat?: number | null;
  alamatLng?: number | null;
  catatan?: string | null;
}

export interface ItemPesanan {
  nama: string;
  qty: number;
  harga: number;
}

/** Bentuk pesanan yang dikirim backend (GET /api/orders). */
export interface PesananDto {
  kode: string;
  pembeli: string;
  metode: string;
  lunas: boolean;
  status: StatusPesanan;
  total: number;
  dibuatPada: string;
  items: ItemPesanan[];
  alamat?: string | null;
  alamatLat?: number | null;
  alamatLng?: number | null;
  catatan?: string | null;
}
