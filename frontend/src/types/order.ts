export type StatusPesanan = "Baru" | "Diproses" | "Selesai" | "Dibatalkan";
export type FilterPesanan = "Semua" | StatusPesanan;

/** Status tagihan pesanan (tabel `pembayaran`). */
export type StatusBayar = "menunggu" | "berhasil" | "gagal" | "kedaluwarsa";

/**
 * Alasan dana pembeli perlu dikembalikan: "setelah_batal" = uang masuk untuk pesanan yang sudah dibatalkan;
 * "pembayaran_ganda" = pembayaran kedua untuk pesanan yang masih berjalan (pesanan tetap sah dan sudah lunas).
 */
export type AlasanRefund = "setelah_batal" | "pembayaran_ganda";

/** Pembayaran pesanan menurut sudut pandang toko (bagian dari GET /api/orders). */
export interface PembayaranPesanan {
  status: StatusBayar;
  /** "manual" untuk COD/pesanan lama, "midtrans" bila dibayar lewat Midtrans Snap */
  penyedia: "manual" | "midtrans";
  /** Jumlah yang ditagihkan ke pembeli (total + ongkir) */
  jumlah: number;
  /** ISO 8601; null bila belum dibayar */
  dibayarPada: string | null;
  /** ISO 8601: batas bayar pesanan non-COD; null untuk COD dan pesanan lama */
  kedaluwarsaPada: string | null;
  /** payment_type Midtrans setelah diketahui, mis. "bank_transfer", "echannel", "qris", "gopay" */
  jenisBayar: string | null;
  /** order_id Midtrans percobaan bayar terakhir */
  referensi: string | null;
  /** Ada dana pembeli yang perlu dikembalikan lewat admin pasar (alasannya di alasanRefund) */
  perluRefund: boolean;
  /**
   * Alasan perluRefund; null bila tidak perlu refund. Opsional: backend versi lama belum mengirimnya. toPesanan
   * selalu mengisinya; baca lewat alasanRefund() di lib/pembayaran yang juga memakai aturan cadangan yang sama.
   */
  alasanRefund?: AlasanRefund | null;
}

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
  /** Nama singkat metode, mis. "QRIS", "BCA VA", "COD" ("GoPay Auto-deduct" lama sudah dibaca sebagai "GoPay") */
  metode: string;
  lunas: boolean;
  status: StatusPesanan;
  /** Ongkos kirim yang dibayar pembeli; 0 untuk pesanan lama/ambil di lapak */
  ongkir: number;
  /** total + ongkir: yang ditagihkan ke pembeli */
  totalBayar: number;
  /** COD atau sudah lunas: boleh diterima/diselesaikan dan dipanggilkan kurir (backend tetap penentunya) */
  bisaDiproses: boolean;
  /** null bila pesanan belum punya catatan pembayaran */
  pembayaran: PembayaranPesanan | null;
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
  // Data pembayaran di bawah ini opsional agar respons backend versi lama tetap terbaca (lihat toPesanan).
  ongkir?: number;
  totalBayar?: number;
  bisaDiproses?: boolean;
  pembayaran?: Partial<PembayaranPesanan> | null;
}
