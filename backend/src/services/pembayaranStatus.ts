import type { AlasanRefund, PembayaranTokoDto, StatusBayar, StatusPesanan } from "../types";
import { teleponBiteship } from "../utils/telepon";
import { metodeMidtrans, susunItemMidtrans, waktuDariIdPercobaan, waktuMidtrans, type HasilMidtrans } from "./midtrans";

// Aturan murni pembayaran (tanpa database dan jaringan) agar mudah diuji: kapan pesanan dianggap lunas, bisa dibayar,
// dibatalkan, atau diproses; sesi Snap mana yang masih bisa dipakai ulang dan isi permintaan sesi baru; bentuk data
// pembayaran untuk pembeli dan toko; transisi status dari hasil Midtrans; alamat halaman selesai Snap; dan isi halaman
// selesai pembayaran.

/** Galat yang aman ditampilkan ke pengguna (status HTTP untuk balasan backend). */
export class GalatPembayaran extends Error {
  constructor(
    message: string,
    public readonly status = 409,
  ) {
    super(message);
    this.name = "GalatPembayaran";
  }
}

export const PESAN_BAYAR = {
  belumDibayarToko: "Pesanan belum dibayar pembeli. Tunggu sampai status pembayaran Lunas.",
  sudahDibayarToko: "Pesanan sudah dibayar pembeli. Hubungi admin pasar untuk pembatalan dan pengembalian dana.",
  sudahDibayarPembeli: "Pesanan sudah dibayar, jadi tidak bisa dibatalkan dari aplikasi. Hubungi admin pasar untuk pembatalan dan pengembalian dana.",
  sudahDibayar: "Pesanan ini sudah dibayar.",
  sudahDibatalkan: "Pesanan ini sudah dibatalkan.",
  lewatBatas: "Batas waktu pembayaran sudah lewat, jadi pesanan dibatalkan otomatis. Silakan pesan ulang.",
  hampirLewat: "Batas waktu pembayaran hampir habis, jadi pesanan tidak bisa dibayar lagi. Pesanan akan dibatalkan otomatis.",
  cod: "Pesanan COD dibayar tunai saat pesanan diantar, jadi tidak perlu pembayaran online.",
  belumDikonfigurasi: "Pembayaran online belum tersedia. Hubungi admin pasar.",
  midtransGagal: "Layanan pembayaran sedang bermasalah. Coba lagi sebentar.",
  midtransLambat: "Layanan pembayaran tidak merespons. Coba lagi sebentar.",
  gagalBatalMidtrans: "Pembatalan pembayaran di Midtrans gagal. Coba lagi sebentar.",
  sedangDiperbarui: "Pesanan sedang diperbarui. Coba lagi sebentar.",
} as const;

/** Baris tabel `pembayaran` (nama kolom apa adanya). */
export interface DataPembayaran {
  metode: string;
  jumlah: number;
  status: StatusBayar;
  penyedia: string;
  /** order_id Midtrans percobaan terkini; sesi lama = kode pesanan */
  referensi: string | null;
  /** redirect_url Snap */
  kode_bayar: string | null;
  /** Batas bayar: tetap sejak pesanan dibuat; NULL untuk COD dan pesanan lama (tidak pernah lewat) */
  kedaluwarsa_pada: Date | null;
  dibayar_pada: Date | null;
  id_transaksi: string | null;
  jenis_bayar: string | null;
  percobaan: number;
  disinkron_pada: Date | null;
  perlu_refund: number | boolean;
}

/** Tagihan pesanan menurut sudut pandang pembeli. */
export interface PembayaranDto {
  metode: string;
  jumlah: number;
  status: StatusBayar;
  penyedia: "manual" | "midtrans";
  /**
   * redirect_url Snap; hanya terisi selama status menunggu dan sesi Snap-nya belum berakhir (akhirSesiSnap: 0-59 detik
   * sebelum batas bayar, karena expiry Snap memakai menit penuh)
   */
  kodeBayar: string | null;
  /** Batas bayar (ISO 8601); null untuk COD dan pesanan lama */
  kedaluwarsaPada: string | null;
  /**
   * Detik penuh dari saat balasan disusun sampai batas bayar (0 bila sudah lewat; null tanpa batas). Dipakai aplikasi
   * untuk hitung mundur yang tidak bergantung pada jam perangkat.
   */
  sisaDetik: number | null;
  dibayarPada: string | null;
  /** payment_type Midtrans setelah pembeli memilih metode, mis. "bank_transfer", "echannel", "qris", "gopay" */
  jenisBayar: string | null;
  /**
   * Bisa (lanjut) dibayar online sekarang: sesi Snap yang belum berakhir bisa dibuka lagi, atau sisa batas bayar cukup
   * untuk sesi baru (minimal 2 menit penuh). Lihat bisaDibayarOnline.
   */
  bisaDibayar: boolean;
  /** Ada dana yang dikembalikan manual oleh admin pasar (lihat alasanRefund) */
  perluRefund: boolean;
  /** Null kecuali perluRefund: "setelah_batal" bila pesanan Dibatalkan, selain itu "pembayaran_ganda" */
  alasanRefund: AlasanRefund | null;
}

const iso = (d: Date | null) => d?.toISOString() ?? null;

/** True bila batas bayar sudah lewat. Null = tanpa batas (COD dan pesanan lama), tidak pernah lewat. */
export const batasLewat = (kedaluwarsaPada: Date | null | undefined, sekarang: Date = new Date()): boolean =>
  kedaluwarsaPada != null && kedaluwarsaPada.getTime() <= sekarang.getTime();

/** Detik penuh dari `sekarang` sampai batas bayar (dibulatkan ke bawah; 0 bila sudah lewat); null bila tanpa batas. */
export const sisaDetikBayar = (kedaluwarsaPada: Date | null, sekarang: Date = new Date()): number | null =>
  kedaluwarsaPada ? Math.max(0, Math.floor((kedaluwarsaPada.getTime() - sekarang.getTime()) / 1000)) : null;

/** Sebab perlu refund: null bila tidak perlu; "setelah_batal" bila pesanan Dibatalkan; selain itu "pembayaran_ganda". */
export const alasanRefund = (perluRefund: boolean | number, statusPesanan: StatusPesanan): AlasanRefund | null =>
  !perluRefund ? null : statusPesanan === "Dibatalkan" ? "setelah_batal" : "pembayaran_ganda";

/** Lunas berarti pesanan.lunas = 1 dan tagihan berhasil (pesanan tanpa baris tagihan: cukup lunas). */
export const sudahDibayar = (lunas: boolean | number, statusBayar?: StatusBayar | null): boolean =>
  Boolean(lunas) && (statusBayar == null || statusBayar === "berhasil");

/** Toko boleh menerima/menyelesaikan pesanan: COD, atau pembayaran online sudah lunas. */
export const bisaDiprosesToko = (metode: string, lunas: boolean | number, statusBayar?: StatusBayar | null): boolean =>
  metode === "COD" || sudahDibayar(lunas, statusBayar);

/** Pembeli boleh membatalkan selama pesanan masih Baru dan belum dibayar (metode apa pun, termasuk COD). */
export const bisaDibatalkanPembeli = (statusPesanan: StatusPesanan, lunas: boolean | number, statusBayar?: StatusBayar | null): boolean =>
  statusPesanan === "Baru" && !sudahDibayar(lunas, statusBayar);

/**
 * Pesanan bisa (lanjut) dibayar online sekarang: bukan COD, masih Baru, tagihan menunggu/gagal, batas bayar belum lewat,
 * dan ada sesi Snap yang belum berakhir (akhirSesiSnap) sehingga bisa dibuka lagi, atau sisa batas bayarnya cukup untuk
 * sesi baru (minimal 2 menit penuh; di bawah itu mulaiPembayaran menolak sesi baru dengan 409 hampirLewat, jadi tombol
 * bayar tidak ditawarkan).
 */
export function bisaDibayarOnline(
  b: Pick<DataPembayaran, "status" | "penyedia" | "kode_bayar" | "referensi" | "kedaluwarsa_pada">,
  pesanan: { status: StatusPesanan; metode: string },
  sekarang: Date = new Date(),
): boolean {
  if (pesanan.metode === "COD" || pesanan.status !== "Baru") return false;
  if ((b.status !== "menunggu" && b.status !== "gagal") || batasLewat(b.kedaluwarsa_pada, sekarang)) return false;
  const sesiTerbuka = b.status === "menunggu" && b.penyedia === "midtrans" && Boolean(b.kode_bayar) && Boolean(b.referensi) && sesiSnapBelumBerakhir(b, sekarang);
  return sesiTerbuka || !b.kedaluwarsa_pada || b.kedaluwarsa_pada.getTime() - sekarang.getTime() >= SISA_MIN_SESI_MS;
}

export function keDtoPembayaranPembeli(b: DataPembayaran, pesanan: { status: StatusPesanan; metode: string }, sekarang: Date = new Date()): PembayaranDto {
  return {
    metode: b.metode,
    jumlah: b.jumlah,
    status: b.status,
    penyedia: b.penyedia === "midtrans" ? "midtrans" : "manual",
    kodeBayar: b.status === "menunggu" && sesiSnapBelumBerakhir(b, sekarang) ? b.kode_bayar : null,
    kedaluwarsaPada: iso(b.kedaluwarsa_pada),
    sisaDetik: sisaDetikBayar(b.kedaluwarsa_pada, sekarang),
    dibayarPada: iso(b.dibayar_pada),
    jenisBayar: b.jenis_bayar,
    bisaDibayar: bisaDibayarOnline(b, pesanan, sekarang),
    perluRefund: Boolean(b.perlu_refund),
    alasanRefund: alasanRefund(b.perlu_refund, pesanan.status),
  };
}

export function keDtoPembayaranToko(b: DataPembayaran, statusPesanan: StatusPesanan): PembayaranTokoDto {
  return {
    status: b.status,
    penyedia: b.penyedia === "midtrans" ? "midtrans" : "manual",
    jumlah: b.jumlah,
    dibayarPada: iso(b.dibayar_pada),
    kedaluwarsaPada: iso(b.kedaluwarsa_pada),
    jenisBayar: b.jenis_bayar,
    referensi: b.referensi,
    perluRefund: Boolean(b.perlu_refund),
    alasanRefund: alasanRefund(b.perlu_refund, statusPesanan),
  };
}

// ---------- Sesi Snap ----------

/** Sisa waktu minimal sampai batas bayar agar sesi Snap baru boleh dibuat: durasi expiry Snap minimal 2 menit penuh. */
export const SISA_MIN_SESI_MS = 2 * 60_000;

/**
 * Durasi expiry Snap (menit) untuk sesi yang dimulai pada `mulai` (presisi detik): sisa menit penuh sampai batas bayar,
 * jadi expiry Snap (dan transaksinya) tidak pernah melewati batas bayar. Pesanan lama tanpa batas memakai `batasMenit`.
 * Melempar GalatPembayaran 409 (hampirLewat) bila sisa waktunya kurang dari 2 menit penuh.
 */
export function durasiSnapMenit(kedaluwarsaPada: Date | null, mulai: Date, batasMenit: number): number {
  if (!kedaluwarsaPada) return batasMenit;
  const sisaMs = kedaluwarsaPada.getTime() - mulai.getTime();
  if (sisaMs < SISA_MIN_SESI_MS) throw new GalatPembayaran(PESAN_BAYAR.hampirLewat, 409);
  return Math.floor(sisaMs / 60_000);
}

/** Awal expiry Snap (expiry.start_time) percobaan yang order_id-nya dibuat pada `ms` (idPercobaanBaru): dibulatkan ke detik. */
export const awalSesiSnap = (ms: number): Date => new Date(Math.floor(ms / 1000) * 1000);

/**
 * Akhir sesi Snap percobaan terkini (expiry Snap) pesanan dengan batas bayar. buatSesiSnap memakai waktu di order_id
 * (awalSesiSnap) sebagai awal expiry dan durasiSnapMenit sebagai durasinya, jadi sesi berakhir 0-59 detik sebelum batas
 * bayar; sesudahnya halaman Snap tidak bisa dibayar lagi walau tagihan masih menunggu (pembeli belum memilih metode, jadi
 * Midtrans belum punya transaksinya). order_id tanpa waktu (sesi lama ber-order_id kode pesanan): batas bayar itu sendiri.
 * Null bila tanpa batas bayar.
 */
export function akhirSesiSnap(b: Pick<DataPembayaran, "referensi" | "kedaluwarsa_pada">, sekarang: Date = new Date()): Date | null {
  if (!b.kedaluwarsa_pada) return null;
  const dibuat = b.referensi ? waktuDariIdPercobaan(b.referensi, sekarang.getTime()) : null;
  if (dibuat === null) return b.kedaluwarsa_pada;
  const mulai = awalSesiSnap(dibuat).getTime();
  return new Date(mulai + Math.floor((b.kedaluwarsa_pada.getTime() - mulai) / 60_000) * 60_000);
}

/** True selama sesi Snap tersimpan belum melewati akhirSesiSnap; tanpa batas bayar selalu true. */
function sesiSnapBelumBerakhir(b: Pick<DataPembayaran, "referensi" | "kedaluwarsa_pada">, sekarang: Date): boolean {
  const akhir = akhirSesiSnap(b, sekarang);
  return akhir === null || sekarang.getTime() < akhir.getTime();
}

/**
 * True bila sesi Snap terkini masih bisa dipakai ulang (pembeli mengetuk Bayar lagi): status menunggu, sesi Midtrans
 * lengkap, dan
 * - pesanan dengan batas bayar: sesi Snap-nya belum berakhir (akhirSesiSnap, tidak pernah melewati batas bayar);
 * - pesanan lama tanpa batas bayar: expiry Snap diperkirakan dari waktu di order_id ditambah `batasMenit` (durasi yang
 *   dipakai saat sesi itu dibuat) dan masih tersisa minimal 2 menit. Sesi yang lebih tua dari itu, dan sesi lama yang
 *   memakai kode pesanan sebagai order_id, ditutup lalu diganti sesi baru.
 */
export function sesiBisaDipakaiUlang(
  b: Pick<DataPembayaran, "status" | "penyedia" | "kode_bayar" | "referensi" | "kedaluwarsa_pada">,
  sekarang: Date,
  batasMenit: number,
): boolean {
  if (b.status !== "menunggu" || b.penyedia !== "midtrans" || !b.kode_bayar || !b.referensi) return false;
  if (b.kedaluwarsa_pada) return sesiSnapBelumBerakhir(b, sekarang);
  const dibuat = waktuDariIdPercobaan(b.referensi, sekarang.getTime());
  return dibuat !== null && dibuat + batasMenit * 60_000 - sekarang.getTime() >= SISA_MIN_SESI_MS;
}

/**
 * True bila tagihan pesanan lama tanpa batas bayar yang sudah Dibatalkan masih perlu dicek ulang ke Midtrans: expiry Snap
 * percobaan `referensi` (waktu di order_id + `batasMenit`, durasi yang dipakai saat sesinya dibuat) belum lewat lebih dari
 * `setelahMs`. VA/QRIS yang terbit sebelum pembatalan masih bisa dibayar sampai expiry itu, karena pesanan lama tidak
 * punya batas bayar yang membatasinya. False untuk order_id tanpa waktu (sesi lama ber-order_id kode pesanan): expiry-nya
 * tidak bisa dihitung.
 */
export function perluCekUlangTanpaBatas(referensi: string, batasMenit: number, setelahMs: number, sekarang: number = Date.now()): boolean {
  const dibuat = waktuDariIdPercobaan(referensi, sekarang);
  return dibuat !== null && awalSesiSnap(dibuat).getTime() + batasMenit * 60_000 + setelahMs > sekarang;
}

export interface KontakPembeli {
  nama: string;
  email: string | null;
  telepon: string | null;
}

/** customer_details Snap: nama akun (atau nama di pesanan) maks. 30 karakter, email bila wajar, telepon berformat 08xx. */
export function pelangganMidtrans(kontak: KontakPembeli | null, namaPesanan: string): { first_name: string; email?: string; phone?: string } {
  const nama = (kontak?.nama || namaPesanan).trim().slice(0, 30) || "Pembeli";
  const email = kontak?.email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(kontak.email) ? kontak.email : null;
  const telepon = teleponBiteship(kontak?.telepon);
  return { first_name: nama, ...(email ? { email } : {}), ...(telepon ? { phone: telepon } : {}) };
}

export interface MasukanSnap {
  /** order_id percobaan ini (idPercobaanBaru) */
  orderId: string;
  kode: string;
  metode: string;
  /** Tagihan: total + ongkir */
  jumlah: number;
  ongkir: number;
  items: { produkId: number | null; nama: string; harga: number; qty: number }[];
  kontak: KontakPembeli | null;
  /** Nama pembeli yang tercatat di pesanan (cadangan bila akun tidak punya nama) */
  namaPembeli: string;
  /** Batas bayar pesanan; null = pesanan lama tanpa batas */
  kedaluwarsaPada: Date | null;
  /** Awal expiry Snap: awalSesiSnap(waktu di order_id), agar akhir sesinya bisa dihitung ulang dari order_id (akhirSesiSnap) */
  mulai: Date;
  /** batasBayarMenit(): durasi expiry pesanan lama tanpa batas */
  batasMenit: number;
  /** Alamat halaman selesai bertanda untuk order_id ini (alamatHalamanSelesai); null = callbacks.finish tidak dikirim */
  urlSelesai: string | null;
}

/**
 * Isi POST /snap/v1/transactions untuk satu percobaan bayar. expiry dimulai `mulai` dengan durasiSnapMenit (melempar
 * GalatPembayaran 409 bila sisa batas bayar kurang dari 2 menit). callbacks.finish memakai alamat bertanda; blok gopay
 * hanya untuk pesanan GoPay, karena Midtrans menolak gopay.callback_url bila GoPay tidak termasuk enabled_payments
 * (400 "Gopay callback url can't be used if gopay payment type is not enabled").
 */
export function isiPermintaanSnap(m: MasukanSnap): Record<string, unknown> {
  const durasi = durasiSnapMenit(m.kedaluwarsaPada, m.mulai, m.batasMenit);
  const metodeSnap = metodeMidtrans(m.metode);
  return {
    transaction_details: { order_id: m.orderId, gross_amount: m.jumlah },
    enabled_payments: metodeSnap,
    item_details: susunItemMidtrans(m.items, m.ongkir, m.jumlah, m.kode),
    customer_details: pelangganMidtrans(m.kontak, m.namaPembeli),
    expiry: { start_time: waktuMidtrans(m.mulai), unit: "minute", duration: durasi },
    ...(m.urlSelesai ? { callbacks: { finish: m.urlSelesai } } : {}),
    ...(m.urlSelesai && metodeSnap?.includes("gopay") ? { gopay: { enable_callback: true, callback_url: m.urlSelesai } } : {}),
  };
}

// ---------- Transisi status dari hasil Midtrans ----------

/** Kejadian pembayaran yang dicatat di log audit. */
export type AuditPembayaran =
  | "pembayaran_berhasil"
  | "pembayaran_setelah_batal"
  | "pembayaran_ganda"
  | "pembayaran_jumlah_tidak_cocok"
  | "pembayaran_status_tidak_konsisten"
  | "pembayaran_dikembalikan";

export interface MasukanTransisi {
  /** Status tagihan yang tersimpan */
  status: StatusBayar;
  /** Status Midtrans yang sudah dipetakan (petakanStatusMidtrans) */
  hasil: HasilMidtrans;
  /** order_id hasil ini adalah percobaan bayar terkini (pembayaran.referensi) */
  percobaanTerkini: boolean;
  /** gross_amount Midtrans sama dengan pembayaran.jumlah */
  jumlahCocok: boolean;
  statusPesanan: StatusPesanan;
  /** Hasil lunas ini untuk transaksi Midtrans lain dari yang sudah tercatat lunas (pembeli membayar dua kali) */
  transaksiLain?: boolean;
  /** Batas bayar pesanan (tetap sejak pesanan dibuat); null = tanpa batas */
  kedaluwarsaPada: Date | null;
  /** Waktu hasil ini diterapkan */
  sekarang: Date;
}

export interface KeputusanTransisi {
  /** Status tagihan sesudahnya (sama dengan sebelumnya bila tidak berubah) */
  status: StatusBayar;
  /** Baru saja lunas: pesanan.lunas = 1 dan dibayar_pada diisi bila masih kosong */
  lunas: boolean;
  /** Tandai perlu_refund: uang masuk untuk pesanan yang sudah dibatalkan, atau pembayaran ganda */
  perluRefund: boolean;
  /** Batalkan pesanan yang masih Baru (stok kembali) karena transaksinya kedaluwarsa setelah batas bayar lewat */
  batalkanPesanan: boolean;
  /** Simpan jenis_bayar dan id_transaksi dari Midtrans */
  simpanDetail: boolean;
  /** Aksi log audit bila kejadian ini perlu dicatat */
  audit: AuditPembayaran | null;
}

/**
 * Status tagihan berikutnya dari hasil Midtrans. Aturannya:
 * - berhasil tidak pernah diturunkan. Pending setelah lunas hanya bacaan lama (tanpa catatan); gagal/kedaluwarsa atau
 *   refund/chargeback setelah lunas dicatat (audit) tanpa mengubah apa pun;
 * - menunggu/gagal/kedaluwarsa -> berhasil hanya bila jumlahnya sama; pesanan yang sudah Dibatalkan tetap Dibatalkan
 *   tetapi ditandai perlu refund. Selain menjadi berhasil, tagihan pesanan yang sudah Dibatalkan tidak berubah lagi;
 * - menunggu -> gagal (bisa dibayar lagi selama batas bayar belum lewat);
 * - transaksi kedaluwarsa, hanya untuk pesanan yang masih Baru: bila batas bayar sudah lewat, menunggu/gagal ->
 *   kedaluwarsa dan pesanan dibatalkan; bila belum lewat (expiry Midtrans lebih dulu) atau tanpa batas bayar,
 *   menunggu -> gagal tanpa membatalkan pesanan;
 * - pending hanya memperbarui jenis bayar dan id transaksi;
 * - hasil untuk order_id selain percobaan terkini hanya dipakai bila artinya lunas.
 */
export function transisiPembayaran(m: MasukanTransisi): KeputusanTransisi {
  const tetap: KeputusanTransisi = { status: m.status, lunas: false, perluRefund: false, batalkanPesanan: false, simpanDetail: false, audit: null };

  if (m.hasil === "berhasil") {
    if (!m.jumlahCocok) return { ...tetap, audit: "pembayaran_jumlah_tidak_cocok" };
    if (m.status === "berhasil") return m.transaksiLain ? { ...tetap, perluRefund: true, audit: "pembayaran_ganda" } : tetap;
    const setelahBatal = m.statusPesanan === "Dibatalkan";
    return {
      status: "berhasil",
      lunas: true,
      perluRefund: setelahBatal,
      batalkanPesanan: false,
      simpanDetail: true,
      audit: setelahBatal ? "pembayaran_setelah_batal" : "pembayaran_berhasil",
    };
  }

  // Selain lunas, hanya hasil percobaan terkini yang berarti (sesi lama yang batal/kedaluwarsa sudah diganti)
  if (!m.percobaanTerkini) return tetap;
  if (m.status === "berhasil") {
    // Pending setelah lunas: Midtrans belum selesai memperbarui (bacaan lama), bukan pertentangan
    if (m.hasil === "menunggu") return tetap;
    return { ...tetap, audit: m.hasil === "dikembalikan" ? "pembayaran_dikembalikan" : "pembayaran_status_tidak_konsisten" };
  }

  switch (m.hasil) {
    case "menunggu":
      return m.status === "menunggu" ? { ...tetap, simpanDetail: true } : tetap;
    case "gagal":
      return m.status === "menunggu" && m.statusPesanan !== "Dibatalkan" ? { ...tetap, status: "gagal", simpanDetail: true } : tetap;
    case "kedaluwarsa":
      if (m.statusPesanan !== "Baru") return tetap;
      if (batasLewat(m.kedaluwarsaPada, m.sekarang)) {
        return m.status === "menunggu" || m.status === "gagal" ? { ...tetap, status: "kedaluwarsa", simpanDetail: true, batalkanPesanan: true } : tetap;
      }
      // Tanpa batas bayar, atau transaksi Midtrans berakhir sebelum batas bayar: pembeli bisa mencoba bayar lagi
      return m.status === "menunggu" ? { ...tetap, status: "gagal", simpanDetail: true } : tetap;
    case "dikembalikan":
      // Refund untuk tagihan yang belum tercatat lunas: tidak wajar, cukup dicatat
      return { ...tetap, audit: "pembayaran_status_tidak_konsisten" };
  }
}

// ---------- Halaman selesai Snap ----------

/**
 * Alamat backend untuk callbacks.finish Snap. Di luar production, permintaan dari localhost, 127.0.0.1, atau 10.0.2.2
 * (emulator Android) memakai host itu sendiri; selain itu API_PUBLIC_URL bila diatur; tanpa keduanya null
 * (callbacks.finish tidak dikirim).
 */
export function basisPublikDari(o: { host: string; protokol: string; produksi: boolean; apiPublicUrl: string | null | undefined }): string | null {
  const host = o.host.trim();
  if (!o.produksi && /^(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d{1,5})?$/i.test(host)) {
    return `${o.protokol === "https" ? "https" : "http"}://${host}`;
  }
  const api = (o.apiPublicUrl ?? "").trim().replace(/\/+$/, "");
  return /^https?:\/\/\S+$/i.test(api) ? api : null;
}

/**
 * callbacks.finish (dan gopay.callback_url) satu percobaan bayar: <basis>/api/public/payments/midtrans/finish/<order_id>/<tanda>,
 * dengan tanda dari tandaHalamanSelesai(order_id). Midtrans menambahkan query string sendiri; yang berlaku jalur bertanda ini.
 */
export const alamatHalamanSelesai = (basisPublik: string, orderId: string, tanda: string): string =>
  `${basisPublik}/api/public/payments/midtrans/finish/${encodeURIComponent(orderId)}/${encodeURIComponent(tanda)}`;

export interface RingkasanHalamanSelesai {
  kode: string;
  status: StatusBayar;
  statusPesanan: StatusPesanan;
  perluRefund: boolean;
  /** bisaDibayarOnline saat halaman disusun; false mengganti ajakan "coba bayar lagi" pada status gagal (tidak diisi = true) */
  bisaBayarLagi?: boolean;
}

const ESCAPE: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (teks: string) => teks.replace(/[&<>"']/g, (c) => ESCAPE[c]);

interface IsiHalaman {
  judul: string;
  pesan: string;
  /** Lunas: halaman mencoba menutup diri setelah 4 detik */
  lunas: boolean;
  warna: string;
  ikon: string;
}

function isiHalaman(r: RingkasanHalamanSelesai | null): IsiHalaman {
  if (!r) return { judul: "Pesanan tidak ditemukan", pesan: "Status pembayaran tidak bisa ditampilkan di sini.", lunas: false, warna: "#6b7280", ikon: "?" };
  if (r.status === "berhasil" && r.perluRefund) {
    if (r.statusPesanan === "Dibatalkan") {
      return {
        judul: "Pembayaran diterima",
        pesan: "Pembayaran masuk setelah pesanan dibatalkan. Admin pasar akan memproses pengembalian dana.",
        lunas: true,
        warna: "#b45309",
        ikon: "!",
      };
    }
    return {
      judul: "Pembayaran berhasil",
      pesan: "Terdeteksi pembayaran ganda untuk pesanan ini. Kelebihan dana akan dikembalikan oleh admin pasar.",
      lunas: true,
      warna: "#15803d",
      ikon: "✓",
    };
  }
  if (r.status === "berhasil") return { judul: "Pembayaran berhasil", pesan: "Terima kasih, pembayaran sudah diterima. Penjual akan segera memproses pesanan.", lunas: true, warna: "#15803d", ikon: "✓" };
  if (r.status === "kedaluwarsa") return { judul: "Batas waktu pembayaran habis", pesan: "Pesanan dibatalkan otomatis karena belum dibayar sampai batas waktu.", lunas: false, warna: "#b91c1c", ikon: "!" };
  if (r.statusPesanan === "Dibatalkan") return { judul: "Pesanan dibatalkan", pesan: "Pesanan ini sudah dibatalkan, jadi tidak perlu dibayar lagi.", lunas: false, warna: "#b91c1c", ikon: "!" };
  if (r.status === "gagal") {
    const pesan = r.bisaBayarLagi === false
      ? "Pembayaran gagal atau dibatalkan, dan batas waktu pembayaran hampir habis. Pesanan akan dibatalkan otomatis."
      : "Pembayaran gagal atau dibatalkan. Kamu bisa mencoba bayar lagi dari aplikasi selama batas waktu belum lewat.";
    return { judul: "Pembayaran belum berhasil", pesan, lunas: false, warna: "#b91c1c", ikon: "!" };
  }
  return {
    judul: "Menunggu pembayaran",
    pesan: "Selesaikan pembayaran sesuai petunjuk di halaman Midtrans. Status pesanan di aplikasi diperbarui otomatis setelah pembayaran diterima.",
    lunas: false,
    warna: "#1d4ed8",
    ikon: "…",
  };
}

/** Halaman tanpa data pesanan: alamat selesai lama (tanpa tanda) atau tanda yang tidak cocok. */
const ISI_UMUM: IsiHalaman = { judul: "Kembali ke aplikasi", pesan: "Status pembayaran bisa dilihat di aplikasi Pasar Oro-Oro Dowo.", lunas: false, warna: "#2e7d32", ikon: "i" };

function htmlHalaman(isi: IsiHalaman, kode: string | null, petunjukAplikasi: boolean, nonce: string): string {
  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(isi.judul)} - Pasar Oro-Oro Dowo</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; box-sizing: border-box;
         background: #f4f6f3; color: #1f2937; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { width: 100%; max-width: 420px; background: #fff; border-radius: 16px; padding: 32px 24px; text-align: center; box-shadow: 0 6px 24px rgba(0, 0, 0, .08); }
  .ikon { width: 64px; height: 64px; margin: 0 auto; border-radius: 50%; display: flex; align-items: center; justify-content: center;
          font-size: 32px; font-weight: 700; color: #fff; background: ${isi.warna}; }
  h1 { font-size: 1.35rem; margin: 16px 0 8px; }
  p { margin: 8px 0; line-height: 1.5; color: #4b5563; }
  .kode { font-weight: 600; color: #1f2937; }
  button { margin-top: 20px; width: 100%; padding: 14px; border: 0; border-radius: 12px; background: #2e7d32; color: #fff; font-size: 1rem; font-weight: 600; cursor: pointer; }
  .kecil { font-size: .85rem; color: #6b7280; }
</style>
</head>
<body>
<main>
  <div class="ikon" aria-hidden="true">${escapeHtml(isi.ikon)}</div>
  <h1>${escapeHtml(isi.judul)}</h1>
  ${kode !== null ? `<p>Pesanan <span class="kode">${escapeHtml(kode)}</span></p>` : ""}
  <p>${escapeHtml(isi.pesan)}</p>
  ${petunjukAplikasi ? "<p>Silakan kembali ke aplikasi Pasar Oro-Oro Dowo untuk melihat status pesanan.</p>" : ""}
  <button type="button" id="tutup">Tutup halaman ini</button>
  ${isi.lunas ? `<p class="kecil">Halaman ini akan ditutup otomatis.</p>` : ""}
</main>
<script nonce="${escapeHtml(nonce)}">
  document.getElementById("tutup").addEventListener("click", function () { window.close(); });
  ${isi.lunas ? "setTimeout(function () { window.close(); }, 4000);" : ""}
</script>
</body>
</html>
`;
}

/**
 * Halaman HTML kecil tujuan redirect Snap. Semua nilai di-escape; satu-satunya skrip memakai `nonce` (Content-Security-Policy
 * diatur di controller). Tombol "Tutup halaman ini" memanggil window.close(); bila sudah lunas dicoba otomatis setelah 4 detik.
 */
export function halamanSelesaiHtml(r: RingkasanHalamanSelesai | null, nonce: string): string {
  return htmlHalaman(isiHalaman(r), r?.kode ?? null, true, nonce);
}

/**
 * Halaman umum tanpa membaca data apa pun ("Kembali ke aplikasi"): untuk alamat selesai lama tanpa tanda dan tanda yang
 * tidak cocok. Bentuknya sama dengan halamanSelesaiHtml (skrip ber-nonce, tombol tutup), tanpa tutup otomatis.
 */
export function halamanUmumHtml(nonce: string): string {
  return htmlHalaman(ISI_UMUM, null, false, nonce);
}
