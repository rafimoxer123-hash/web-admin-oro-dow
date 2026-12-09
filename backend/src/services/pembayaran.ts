import type { PoolConnection } from "mysql2/promise";
import { batasBayarMenit } from "../config";
import { PembayaranModel, type PesananDanBayar } from "../models/pembayaranModel";
import { batalkanDalamTransaksi } from "../models/pesananModel";
import { catatAudit } from "./audit";
import { logger } from "./logger";
import {
  batalkanSesiSnap,
  batalkanTransaksi,
  buatTransaksiCore,
  buatTransaksiSnap,
  GalatMidtrans,
  idPercobaanBaru,
  kedaluwarsakanTransaksi,
  kodeDariIdPercobaan,
  konfigurasiMidtrans,
  metodeMidtrans,
  orderIdMilikPesanan,
  parseWaktuMidtrans,
  payloadMetodeCore,
  petakanStatusMidtrans,
  statusTransaksi,
  susunItemMidtrans,
  tandaHalamanSelesai,
  tokenDariRedirectUrl,
  waktuDariIdPercobaan,
  waktuMidtrans,
  type HasilChargeCore,
  type StatusMidtrans,
} from "./midtrans";
import {
  alamatHalamanSelesai,
  awalSesiSnap,
  batasLewat,
  bisaDibayarOnline,
  GalatPembayaran,
  isiPermintaanSnap,
  perluCekUlangTanpaBatas,
  PESAN_BAYAR,
  sesiBisaDipakaiUlang,
  SISA_MIN_SESI_MS,
  sudahDibayar,
  transisiPembayaran,
  type DataPembayaran,
  type KeputusanTransisi,
  type RingkasanHalamanSelesai,
} from "./pembayaranStatus";

// Alur pembayaran online lewat Midtrans (Snap redirect_url maupun Core API in-app): membuat/memakai ulang sesi bayar,
// menyinkronkan status dari Midtrans (webhook tidak menjangkau localhost, jadi status juga ditanyakan sendiri: saat
// pesanan dibuka, tombol cek status, halaman selesai, dan penyapu tiap 60 detik), membatalkan pesanan yang lewat batas
// bayar, serta pembatalan oleh pembeli atau toko. Perubahan database berjalan dalam transaksi singkat yang mengunci
// baris pesanan dan pembayarannya; kunci itu tidak pernah dipegang selama memanggil Midtrans (pembuatan pesanan lain
// tidak ikut menunggu).

const PENYAPU_MS = 60_000;
const PENYAPU_BATAS = 20;
/** Tagihan pesanan yang sudah dibatalkan dicek ulang ke Midtrans paling sering tiap 2 menit... */
const CEK_BATAL_JEDA_MS = 120_000;
/**
- ...sampai 30 menit setelah expiry Snap percobaan terakhirnya: batas bayar (expiry Snap tidak pernah melewatinya), atau
- untuk pesanan lama tanpa batas bayar, waktu percobaan + batasBayarMenit() (perluCekUlangTanpaBatas).
 */
const CEK_BATAL_SETELAH_BATAS_MS = 30 * 60_000;

/** Waktu sekarang dibulatkan ke detik, sama dengan presisi kolom DATETIME. */
const detikIni = () => new Date(Math.floor(Date.now() / 1000) * 1000);

/** Catatan galat tanpa membocorkan apa pun: GalatMidtrans hanya membawa status HTTP dan pesan Midtrans. */
function catatGalat(error: unknown, konteks: Record<string, unknown>, pesan: string) {
  if (error instanceof GalatMidtrans) {
    logger.warn({ ...konteks, httpStatus: error.httpStatus, jenis: error.jenis, pesanMidtrans: error.pesan }, pesan);
  } else if (error instanceof GalatPembayaran) {
    logger.warn({ ...konteks, alasan: error.message }, pesan);
  } else {
    logger.error({ ...konteks, err: error }, pesan);
  }
}

/** Pekerjaan setelah transaksi selesai: catatan audit dan merapikan percobaan bayar lain di Midtrans. */
interface TindakLanjut {
  audit: { aksi: string; detail: string }[];
  /** order_id percobaan lain yang mungkin masih bisa dibayar (dicek, lalu dibatalkan bila masih pending) */
  rapikan: string | null;
}

const tanpaTindakLanjut = (): TindakLanjut => ({ audit: [], rapikan: null });

/** Percobaan bayar yang masih terbuka di Midtrans (sesi Snap/Core yang belum lunas/gagal), atau null. */
const percobaanTerbuka = (k: PesananDanBayar): string | null =>
  k.bayar && k.bayar.penyedia === "midtrans" && k.bayar.status === "menunggu" ? k.bayar.referensi : null;

// ---------- Menerapkan hasil Midtrans ----------

/** Menerapkan status Midtrans ke tagihan yang barisnya sudah dikunci `conn` (aturan di transisiPembayaran). */
async function terapkanDalamKunci(conn: PoolConnection, k: PesananDanBayar, orderId: string, s: StatusMidtrans): Promise<{ keputusan: KeputusanTransisi; tindak: TindakLanjut }> {
  const o = k.pesanan;
  const b = k.bayar!;
  const percobaanTerkini = b.referensi === orderId;
  const sekarang = detikIni();
  const keputusan = transisiPembayaran({
    status: b.status,
    hasil: petakanStatusMidtrans(s.transaction_status, s.fraud_status),
    percobaanTerkini,
    jumlahCocok: Number(s.gross_amount) === b.jumlah,
    statusPesanan: o.status,
    transaksiLain: Boolean(b.id_transaksi && s.transaction_id && b.id_transaksi !== s.transaction_id),
    kedaluwarsaPada: b.kedaluwarsa_pada,
    sekarang,
  });
  await PembayaranModel.terapkan(conn, o.id, {
    status: keputusan.status,
    dibayarPada: keputusan.lunas ? (parseWaktuMidtrans(s.settlement_time) ?? sekarang) : null,
    jenisBayar: keputusan.simpanDetail ? (s.payment_type ?? null) : null,
    idTransaksi: keputusan.simpanDetail ? (s.transaction_id ?? null) : null,
    perluRefund: keputusan.perluRefund,
    // Percobaan lama yang ternyata dibayar menjadi referensi, agar mudah dicocokkan di dashboard Midtrans
    referensi: keputusan.lunas && !percobaanTerkini ? orderId : null,
    disinkronPada: sekarang,
  });
  if (keputusan.lunas) await PembayaranModel.tandaiPesananLunas(conn, o.id);
  if (keputusan.batalkanPesanan) await batalkanDalamTransaksi(conn, o, "kedaluwarsa");

  const tindak = tanpaTindakLanjut();
  // Lunas lewat percobaan lain: percobaan terkini yang masih terbuka ditutup agar pembeli tidak membayar dua kali
  if (keputusan.lunas && !percobaanTerkini && b.referensi && b.status === "menunggu") tindak.rapikan = b.referensi;

  const rincian: Record<NonNullable<KeputusanTransisi["audit"]>, string> = {
    pembayaran_berhasil: `${o.kode} · ${s.payment_type ?? "-"} · Rp${b.jumlah} · ${orderId}`,
    pembayaran_setelah_batal: `${o.kode} · Rp${b.jumlah} masuk setelah pesanan dibatalkan, perlu refund · ${orderId}`,
    pembayaran_ganda: `${o.kode} · pembayaran kedua (transaksi ${s.transaction_id ?? "-"}), perlu refund · ${orderId}`,
    pembayaran_jumlah_tidak_cocok: `${o.kode} · Midtrans Rp${s.gross_amount ?? "-"} tidak sama dengan tagihan Rp${b.jumlah} · ${orderId}`,
    pembayaran_status_tidak_konsisten: `${o.kode} · tagihan ${b.status}, Midtrans ${s.transaction_status} · ${orderId}`,
    pembayaran_dikembalikan: `${o.kode} · Midtrans ${s.transaction_status} · ${orderId}`,
  };
  if (keputusan.audit) {
    tindak.audit.push({ aksi: keputusan.audit, detail: rincian[keputusan.audit] });
    if (keputusan.audit !== "pembayaran_berhasil") {
      logger.warn({ kode: o.kode, orderId, aksi: keputusan.audit, transactionStatus: s.transaction_status }, "Hasil Midtrans perlu diperiksa admin pasar");
    }
  }
  if (keputusan.batalkanPesanan) tindak.audit.push({ aksi: "pesanan_kedaluwarsa", detail: `${o.kode} · transaksi Midtrans kedaluwarsa · ${orderId}` });
  return { keputusan, tindak };
}

async function jalankanTindakLanjut(pesananId: number, t: TindakLanjut): Promise<void> {
  for (const a of t.audit) await catatAudit(null, a.aksi, "pesanan", pesananId, a.detail);
  if (t.rapikan) await rapikanPercobaanLain(pesananId, t.rapikan).catch((e: unknown) => catatGalat(e, { pesananId, orderId: t.rapikan }, "Gagal merapikan percobaan bayar lain di Midtrans"));
}

/** Percobaan lain dari pesanan yang sudah lunas: bila ternyata juga dibayar dicatat sebagai pembayaran ganda; bila masih pending dibatalkan. */
async function rapikanPercobaanLain(pesananId: number, orderId: string): Promise<void> {
  const s = await statusTransaksi(orderId);
  if (!s) return;
  const hasil = petakanStatusMidtrans(s.transaction_status, s.fraud_status);
  if (hasil === "berhasil") await terapkanHasil(pesananId, orderId, s);
  else if (hasil === "menunggu") await batalkanTransaksi(orderId);
}

/**
- Menerapkan status Midtrans untuk `orderId` ke pesanan (transaksi singkat dengan baris terkunci; aturan di
- transisiPembayaran). disinkron_pada selalu diperbarui. @returns keputusan yang diterapkan, null bila pesanan tidak
- punya tagihan.
 */
export async function terapkanHasil(pesananId: number, orderId: string, s: StatusMidtrans): Promise<KeputusanTransisi | null> {
  const hasil = await PembayaranModel.dalamKunci(pesananId, async (conn, k) => (k.bayar ? terapkanDalamKunci(conn, k, orderId, s) : null));
  if (!hasil) return null;
  await jalankanTindakLanjut(pesananId, hasil.tindak);
  return hasil.keputusan;
}

// ---------- Sinkron status ----------

/**
- Menanyakan status satu percobaan bayar (bawaan: yang terkini) ke Midtrans lalu menerapkannya. Dilewati bila bukan sesi
- Midtrans, sudah lunas, `orderId` bukan milik pesanan ini (percobaan terkini, sesi lama = kode pesanan, atau order_id
- berawalan kode pesanan), atau baru disinkronkan kurang dari `minJedaMs` lalu (giliran diklaim dulu di database agar
- permintaan bersamaan tidak bertanya berkali-kali). Melempar GalatMidtrans bila Midtrans bermasalah.
 */
async function sinkronkanSekali(pesananId: number, minJedaMs: number, orderId?: string): Promise<void> {
  const d = await PembayaranModel.baca(pesananId);
  const b = d?.bayar;
  if (!d || !b || b.status === "berhasil") return;
  if (orderId === undefined) {
    if (b.penyedia !== "midtrans" || !b.referensi) return;
  } else if (!orderIdMilikPesanan(orderId, d.pesanan.kode, b.referensi)) {
    // order_id yang bukan milik pesanan ini tidak boleh memakai giliran sinkronnya maupun memicu panggilan ke Midtrans
    logger.warn({ pesananId, orderId }, "Sinkron dilewati: order_id bukan milik pesanan ini");
    return;
  }
  const ref = orderId ?? b.referensi!;
  if (!konfigurasiMidtrans()) throw new GalatPembayaran(PESAN_BAYAR.belumDikonfigurasi, 503);
  const sekarang = detikIni();
  if (!(await PembayaranModel.klaimSinkron(pesananId, sekarang, new Date(sekarang.getTime() - minJedaMs)))) return;
  // Null: transaksi belum ada karena pembeli belum memilih metode bayar di halaman Snap
  const s = await statusTransaksi(ref);
  if (s) await terapkanHasil(pesananId, ref, s);
}

/**
- Sinkron status pembayaran (dibatasi `minJedaMs`) lalu cek batas bayar. Melempar GalatMidtrans/GalatPembayaran
- (untuk tombol cek status: 502/503).
 */
export async function sinkronkanPembayaran(pesananId: number, opsi: { minJedaMs: number }): Promise<void> {
  await sinkronkanSekali(pesananId, opsi.minJedaMs);
  await kedaluwarsakanJikaLewat(pesananId);
}

/** Seperti sinkronkanPembayaran, untuk permintaan baca (detail pesanan): galat hanya dicatat, tidak pernah dilempar. */
export async function segarkanPembayaran(pesananId: number, minJedaMs: number): Promise<void> {
  try {
    await sinkronkanSekali(pesananId, minJedaMs);
  } catch (error) {
    catatGalat(error, { pesananId }, "Sinkron pembayaran Midtrans gagal; data tersimpan dipakai");
    // Midtrans sedang bermasalah: cek batas bayar (yang juga bertanya ke Midtrans) diserahkan ke penyapu agar permintaan tidak lama
    if (error instanceof GalatMidtrans) return;
  }
  try {
    await kedaluwarsakanJikaLewat(pesananId);
  } catch (error) {
    catatGalat(error, { pesananId }, "Pemeriksaan batas bayar gagal; dicoba lagi nanti");
  }
}

// ---------- Mengakhiri transaksi pending di Midtrans ----------

type HasilAkhiri = "berakhir" | "tanpa_perubahan" | "akses_ditolak";

async function cobaAkhiri(ubah: (orderId: string) => Promise<boolean>, ref: string): Promise<HasilAkhiri> {
  try {
    return (await ubah(ref)) ? "berakhir" : "tanpa_perubahan";
  } catch (error) {
    if (error instanceof GalatMidtrans && error.jenis === "akses_ditolak") return "akses_ditolak";
    throw error;
  }
}

async function akhiriTransaksiPending(ref: string): Promise<HasilAkhiri> {
  const batal = await cobaAkhiri(batalkanTransaksi, ref);
  if (batal === "berakhir") return batal;
  const expire = await cobaAkhiri(kedaluwarsakanTransaksi, ref);
  if (expire === "berakhir") return expire;
  return batal === "akses_ditolak" || expire === "akses_ditolak" ? "akses_ditolak" : "tanpa_perubahan";
}

// ---------- Batas bayar ----------

const perluKedaluwarsa = (k: PesananDanBayar | null): boolean =>
  Boolean(k?.bayar && k.pesanan.status === "Baru" && k.bayar.status !== "berhasil" && batasLewat(k.bayar.kedaluwarsa_pada));

export async function kedaluwarsakanJikaLewat(pesananId: number): Promise<boolean> {
  const awal = await PembayaranModel.baca(pesananId);
  if (!perluKedaluwarsa(awal)) return false;
  const ref = percobaanTerbuka(awal!);

  if (ref && konfigurasiMidtrans()) {
    const s = await statusTransaksi(ref);
    if (s) await terapkanHasil(pesananId, ref, s);
    if (!perluKedaluwarsa(await PembayaranModel.baca(pesananId))) return false;
    if (s && petakanStatusMidtrans(s.transaction_status, s.fraud_status) === "menunggu") {
      const hasil = await cobaAkhiri(kedaluwarsakanTransaksi, ref);
      if (hasil === "akses_ditolak") logger.warn({ pesananId, orderId: ref }, "Midtrans menolak akses expire (403); status dicek sekali lagi, lalu pesanan tetap dibatalkan");
      if (hasil !== "berakhir") {
        const s2 = await statusTransaksi(ref);
        if (s2) await terapkanHasil(pesananId, ref, s2);
        if (!perluKedaluwarsa(await PembayaranModel.baca(pesananId))) return false;
      }
    }
  }

  const dibatalkan = await PembayaranModel.dalamKunci(pesananId, async (conn, k) => (perluKedaluwarsa(k) ? batalkanDalamTransaksi(conn, k.pesanan, "kedaluwarsa") : false));
  if (!dibatalkan) return false;
  const kode = awal!.pesanan.kode;
  logger.info({ pesananId, kode }, "Pesanan dibatalkan otomatis karena lewat batas bayar");
  await catatAudit(null, "pesanan_kedaluwarsa", "pesanan", pesananId, `${kode} · batas bayar ${awal!.bayar!.kedaluwarsa_pada!.toISOString()} lewat`);
  return true;
}

// ---------- Mulai bayar (sesi Snap & Core API) ----------

export interface SesiPembayaran {
  redirectUrl: string;
  /** Null bila sesi lama dipakai ulang dan tokennya tidak bisa dibaca dari redirect_url */
  token: string | null;
  /** Batas bayar pesanan; null untuk pesanan lama tanpa batas */
  kedaluwarsaPada: string | null;
  /** True bila sesi Snap baru dibuat (201), false bila sesi yang masih berlaku dipakai ulang (200) */
  baru: boolean;
}

export interface SesiPembayaranCore {
  orderId: string;
  metode: string;
  grossAmount: number;
  kedaluwarsaPada: string | null;
  qrString: string | null;
  qrUrl: string | null;
  deeplinkUrl: string | null;
  bank: string | null;
  vaNumber: string | null;
  billerCode: string | null;
  billKey: string | null;
  baru: boolean;
}

function periksaBisaDibayar(k: PesananDanBayar): void {
  const { pesanan: o, bayar: b } = k;
  if (o.metode === "COD") throw new GalatPembayaran(PESAN_BAYAR.cod, 400);
  if (sudahDibayar(o.lunas, b?.status) || b?.status === "berhasil") throw new GalatPembayaran(PESAN_BAYAR.sudahDibayar, 409);
  if (o.status === "Dibatalkan") throw new GalatPembayaran(b?.status === "kedaluwarsa" ? PESAN_BAYAR.lewatBatas : PESAN_BAYAR.sudahDibatalkan, 409);
  if (o.status !== "Baru") throw new GalatPembayaran("Pesanan ini sudah diproses penjual, jadi tidak bisa dibayar online lagi.", 409);
  if (!b) throw new GalatPembayaran("Tagihan pesanan tidak ditemukan. Hubungi admin pasar.", 409);
  if (!metodeMidtrans(o.metode)) throw new GalatPembayaran("Metode pembayaran pesanan ini tidak bisa dibayar online.", 400);
}

/** Sesi Snap yang tersimpan sebagai jawaban "pakai ulang" (200). */
const sesiTersimpan = (b: DataPembayaran): SesiPembayaran => ({
  redirectUrl: b.kode_bayar!,
  token: tokenDariRedirectUrl(b.kode_bayar),
  kedaluwarsaPada: b.kedaluwarsa_pada?.toISOString() ?? null,
  baru: false,
});

/** Cache sesi Core API di memori sebagai cadangan apabila kolom kode_bayar terbatas panjangnya. */
const cacheSesiCore = new Map<string, Omit<SesiPembayaranCore, "baru">>();

function simpanCacheCore(sesi: SesiPembayaranCore): void {
  const { baru: _baru, ...data } = sesi;
  cacheSesiCore.set(sesi.orderId, data);
  if (cacheSesiCore.size > 500) {
    const pertama = cacheSesiCore.keys().next().value;
    if (pertama) cacheSesiCore.delete(pertama);
  }
}

function bacaSesiCoreTersimpan(b: DataPembayaran, sekarang: Date, batasMenit: number): SesiPembayaranCore | null {
  if (b.penyedia !== "midtrans" || b.status !== "menunggu" || !b.referensi || !b.kode_bayar) return null;
  // Sesi Snap lama (redirect URL) tidak dipakai ulang sebagai sesi Core API
  if (/^https?:\/\//i.test(b.kode_bayar)) return null;

  if (b.kedaluwarsa_pada) {
    if (b.kedaluwarsa_pada.getTime() - sekarang.getTime() < SISA_MIN_SESI_MS) return null;
  } else {
    const mulaiMs = waktuDariIdPercobaan(b.referensi, sekarang.getTime());
    if (!mulaiMs || mulaiMs + batasMenit * 60_000 - sekarang.getTime() < SISA_MIN_SESI_MS) return null;
  }

  if (b.kode_bayar.startsWith("{")) {
    try {
      const p = JSON.parse(b.kode_bayar) as Record<string, unknown>;
      if (typeof p.orderId === "string" && typeof p.metode === "string") {
        const teks = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
        return {
          orderId: p.orderId,
          metode: p.metode,
          grossAmount: typeof p.grossAmount === "number" ? p.grossAmount : b.jumlah,
          kedaluwarsaPada: teks(p.kedaluwarsaPada) ?? b.kedaluwarsa_pada?.toISOString() ?? null,
          qrString: teks(p.qrString),
          qrUrl: teks(p.qrUrl),
          deeplinkUrl: teks(p.deeplinkUrl),
          bank: teks(p.bank),
          vaNumber: teks(p.vaNumber),
          billerCode: teks(p.billerCode),
          billKey: teks(p.billKey),
          baru: false,
        };
      }
    } catch {
      // Lanjut cek cache memori di bawah
    }
  }

  const cached = cacheSesiCore.get(b.referensi);
  return cached ? { ...cached, baru: false } : null;
}

/** Antrean mulai bayar per pesanan di proses ini; entri dihapus begitu antreannya kosong. */
const antreanMulai = new Map<number, Promise<void>>();

async function bergiliran<T>(pesananId: number, fn: () => Promise<T>): Promise<T> {
  const giliran = (antreanMulai.get(pesananId) ?? Promise.resolve()).then(fn);
  const ekor = giliran.then(
    () => undefined,
    () => undefined,
  );
  antreanMulai.set(pesananId, ekor);
  try {
    return await giliran;
  } finally {
    if (antreanMulai.get(pesananId) === ekor) antreanMulai.delete(pesananId);
  }
}

/** Jumlah pesanan yang sedang/menunggu giliran membuat sesi bayar di proses ini (untuk pengujian). */
export const antreanMulaiAktif = (): number => antreanMulai.size;

async function tutupPercobaanLama(pesananId: number, ref: string, kodeBayar: string | null): Promise<boolean> {
  let s = await statusTransaksi(ref);
  if (s && petakanStatusMidtrans(s.transaction_status, s.fraud_status) === "menunggu") {
    try {
      if ((await akhiriTransaksiPending(ref)) !== "berakhir") s = (await statusTransaksi(ref)) ?? s;
    } catch (error) {
      catatGalat(error, { pesananId, orderId: ref }, "Gagal mengakhiri percobaan bayar lama di Midtrans; sesi baru tetap dibuat");
    }
  }
  if (s && petakanStatusMidtrans(s.transaction_status, s.fraud_status) === "berhasil") {
    const keputusan = await terapkanHasil(pesananId, ref, s);
    if (keputusan?.status === "berhasil") return true;
  }
  await tutupHalamanSnap(pesananId, ref, kodeBayar);
  return false;
}

async function buatSesiSnap(k: PesananDanBayar, basisPublik: string | null): Promise<{ orderId: string; token: string; redirectUrl: string }> {
  const o = k.pesanan;
  const b = k.bayar!;
  let ms = Date.now();
  if (b.referensi === idPercobaanBaru(o.kode, ms)) ms++;
  const orderId = idPercobaanBaru(o.kode, ms);
  const [items, kontak] = await Promise.all([PembayaranModel.itemUntukSnap(o.id), o.pembeli_id ? PembayaranModel.kontakUntukSnap(o.pembeli_id) : null]);
  const snap = await buatTransaksiSnap(
    isiPermintaanSnap({
      orderId,
      kode: o.kode,
      metode: o.metode,
      jumlah: b.jumlah,
      ongkir: o.ongkir,
      items,
      kontak,
      namaPembeli: o.pembeli,
      kedaluwarsaPada: b.kedaluwarsa_pada,
      mulai: awalSesiSnap(ms),
      batasMenit: batasBayarMenit(),
      urlSelesai: basisPublik ? alamatHalamanSelesai(basisPublik, orderId, tandaHalamanSelesai(orderId)) : null,
    }),
  );
  return { orderId, token: snap.token, redirectUrl: snap.redirect_url };
}

async function buatSesiCore(k: PesananDanBayar): Promise<SesiPembayaranCore> {
  const o = k.pesanan;
  const b = k.bayar!;
  const metodePayload = payloadMetodeCore(o.metode, o.kode);
  if (!metodePayload) throw new GalatPembayaran("Metode pembayaran pesanan ini tidak bisa dibayar online.", 400);

  let ms = Date.now();
  if (b.referensi === idPercobaanBaru(o.kode, ms)) ms++;
  const orderId = idPercobaanBaru(o.kode, ms);

  const items = await PembayaranModel.itemUntukSnap(o.id);
  const batasMenit = batasBayarMenit();
  const sisaMenit = b.kedaluwarsa_pada
    ? Math.max(2, Math.min(batasMenit, Math.floor((b.kedaluwarsa_pada.getTime() - ms) / 60_000)))
    : batasMenit;

  const charge: HasilChargeCore = await buatTransaksiCore({
    ...metodePayload,
    transaction_details: {
      order_id: orderId,
      gross_amount: b.jumlah,
    },
    item_details: susunItemMidtrans(items, o.ongkir, b.jumlah, o.kode),
    customer_details: {
      first_name: o.pembeli.trim().slice(0, 50) || "Pembeli",
    },
    custom_expiry: {
      order_time: waktuMidtrans(new Date(ms)),
      expiry_duration: sisaMenit,
      unit: "minute",
    },
  });

  const kedaluwarsaPada =
    b.kedaluwarsa_pada?.toISOString() ?? parseWaktuMidtrans(charge.expiry_time)?.toISOString() ?? null;

  return {
    orderId: charge.order_id,
    metode: o.metode,
    grossAmount: b.jumlah,
    kedaluwarsaPada,
    qrString: charge.qr_string ?? null,
    qrUrl: charge.qr_url ?? null,
    deeplinkUrl: charge.deeplink_url ?? null,
    bank: charge.bank ?? null,
    vaNumber: charge.va_number ?? null,
    billerCode: charge.biller_code ?? null,
    billKey: charge.bill_key ?? null,
    baru: true,
  };
}

/** Pesanan lewat batas bayar: dibatalkan otomatis (pembayaran yang ternyata sudah masuk tetap menang), lalu 409. */
async function tolakLewatBatas(pesananId: number): Promise<never> {
  try {
    await kedaluwarsakanJikaLewat(pesananId);
  } catch (error) {
    catatGalat(error, { pesananId }, "Gagal membatalkan pesanan yang lewat batas bayar; dicoba lagi oleh penyapu");
  }
  const akhir = await PembayaranModel.baca(pesananId);
  if (akhir && sudahDibayar(akhir.pesanan.lunas, akhir.bayar?.status)) throw new GalatPembayaran(PESAN_BAYAR.sudahDibayar, 409);
  throw new GalatPembayaran(PESAN_BAYAR.lewatBatas, 409);
}

type RencanaMulai = { jenis: "pakai"; sesi: SesiPembayaran } | { jenis: "lewat" } | { jenis: "buat"; k: PesananDanBayar; tutup: string | null };
type RencanaMulaiCore = { jenis: "pakai"; sesi: SesiPembayaranCore } | { jenis: "lewat" } | { jenis: "buat"; k: PesananDanBayar; tutup: string | null };

export async function mulaiPembayaran(kode: string, pembeliId: number, basisPublik: string | null): Promise<SesiPembayaran> {
  const awal = await PembayaranModel.bacaMilikPembeli(kode, pembeliId);
  if (!awal) throw new GalatPembayaran("Pesanan tidak ditemukan.", 404);
  periksaBisaDibayar(awal);
  if (!konfigurasiMidtrans()) throw new GalatPembayaran(PESAN_BAYAR.belumDikonfigurasi, 503);
  const pesananId = awal.pesanan.id;
  return bergiliran(pesananId, () => mulaiBergiliran(pesananId, basisPublik));
}

async function mulaiBergiliran(pesananId: number, basisPublik: string | null): Promise<SesiPembayaran> {
  try {
    await sinkronkanSekali(pesananId, 15_000);
  } catch (error) {
    catatGalat(error, { pesananId }, "Sinkron sebelum membuat sesi bayar gagal; dilanjutkan");
  }

  const rencana = await PembayaranModel.dalamKunci<RencanaMulai>(pesananId, async (_conn, k) => {
    periksaBisaDibayar(k);
    const b = k.bayar!;
    const sekarang = new Date();
    if (batasLewat(b.kedaluwarsa_pada, sekarang)) return { jenis: "lewat" };
    if (sesiBisaDipakaiUlang(b, sekarang, batasBayarMenit())) return { jenis: "pakai", sesi: sesiTersimpan(b) };
    if (b.kedaluwarsa_pada && b.kedaluwarsa_pada.getTime() - sekarang.getTime() < SISA_MIN_SESI_MS) {
      throw new GalatPembayaran(PESAN_BAYAR.hampirLewat, 409);
    }
    return { jenis: "buat", k, tutup: percobaanTerbuka(k) };
  });
  if (!rencana) throw new GalatPembayaran("Pesanan tidak ditemukan.", 404);
  if (rencana.jenis === "lewat") return tolakLewatBatas(pesananId);
  if (rencana.jenis === "pakai") return rencana.sesi;

  if (rencana.tutup && (await tutupPercobaanLama(pesananId, rencana.tutup, rencana.k.bayar!.kode_bayar))) throw new GalatPembayaran(PESAN_BAYAR.sudahDibayar, 409);
  const { pesanan: o, bayar: dilihat } = rencana.k;
  const snap = await buatSesiSnap(rencana.k, basisPublik);

  let hasil: SesiPembayaran | "lewat" | null;
  try {
    hasil = await PembayaranModel.dalamKunci<SesiPembayaran | "lewat">(pesananId, async (conn, k) => {
      periksaBisaDibayar(k);
      const b = k.bayar!;
      const sekarang = new Date();
      if (batasLewat(b.kedaluwarsa_pada, sekarang)) return "lewat";
      if (b.referensi === dilihat!.referensi) {
        await PembayaranModel.simpanSesi(conn, pesananId, { referensi: snap.orderId, kodeBayar: snap.redirectUrl, waktu: detikIni() });
        return { redirectUrl: snap.redirectUrl, token: snap.token, kedaluwarsaPada: b.kedaluwarsa_pada?.toISOString() ?? null, baru: true };
      }
      if (sesiBisaDipakaiUlang(b, sekarang, batasBayarMenit())) return sesiTersimpan(b);
      throw new GalatPembayaran(PESAN_BAYAR.sedangDiperbarui, 409);
    });
  } catch (error) {
    if (error instanceof GalatPembayaran) logger.info({ kode: o.kode, orderId: snap.orderId, alasan: error.message }, "Sesi Snap baru tidak disimpan karena pesanan berubah");
    throw error;
  }
  if (!hasil) throw new GalatPembayaran("Pesanan tidak ditemukan.", 404);
  if (hasil === "lewat") {
    logger.info({ kode: o.kode, orderId: snap.orderId }, "Sesi Snap baru tidak disimpan karena batas bayar lewat");
    return tolakLewatBatas(pesananId);
  }
  if (hasil.baru) logger.info({ kode: o.kode, orderId: snap.orderId, percobaan: dilihat!.percobaan + 1 }, "Sesi pembayaran Midtrans dibuat");
  else logger.info({ kode: o.kode, orderId: snap.orderId }, "Sesi Snap baru tidak dipakai: sesi lain yang masih berlaku sudah tersimpan");
  return hasil;
}

/** Membuat transaksi Midtrans Core API (QRIS / GoPay / Virtual Account) atau memakai ulang sesi yang masih aktif. */
export async function mulaiPembayaranCore(kode: string, pembeliId: number): Promise<SesiPembayaranCore> {
  const awal = await PembayaranModel.bacaMilikPembeli(kode, pembeliId);
  if (!awal) throw new GalatPembayaran("Pesanan tidak ditemukan.", 404);
  periksaBisaDibayar(awal);
  if (!konfigurasiMidtrans()) throw new GalatPembayaran(PESAN_BAYAR.belumDikonfigurasi, 503);
  const pesananId = awal.pesanan.id;
  return bergiliran(pesananId, () => mulaiBergiliranCore(pesananId));
}

async function mulaiBergiliranCore(pesananId: number): Promise<SesiPembayaranCore> {
  try {
    await sinkronkanSekali(pesananId, 15_000);
  } catch (error) {
    catatGalat(error, { pesananId }, "Sinkron sebelum membuat transaksi Core API gagal; dilanjutkan");
  }

  const batasMenit = batasBayarMenit();
  const rencana = await PembayaranModel.dalamKunci<RencanaMulaiCore>(pesananId, async (_conn, k) => {
    periksaBisaDibayar(k);
    const b = k.bayar!;
    const sekarang = new Date();
    if (batasLewat(b.kedaluwarsa_pada, sekarang)) return { jenis: "lewat" };
    const tersimpan = bacaSesiCoreTersimpan(b, sekarang, batasMenit);
    if (tersimpan) return { jenis: "pakai", sesi: tersimpan };
    if (b.kedaluwarsa_pada && b.kedaluwarsa_pada.getTime() - sekarang.getTime() < SISA_MIN_SESI_MS) {
      throw new GalatPembayaran(PESAN_BAYAR.hampirLewat, 409);
    }
    return { jenis: "buat", k, tutup: percobaanTerbuka(k) };
  });
  if (!rencana) throw new GalatPembayaran("Pesanan tidak ditemukan.", 404);
  if (rencana.jenis === "lewat") return tolakLewatBatas(pesananId);
  if (rencana.jenis === "pakai") return rencana.sesi;

  if (rencana.tutup && (await tutupPercobaanLama(pesananId, rencana.tutup, rencana.k.bayar!.kode_bayar))) {
    throw new GalatPembayaran(PESAN_BAYAR.sudahDibayar, 409);
  }
  const { pesanan: o, bayar: dilihat } = rencana.k;
  const coreSesi = await buatSesiCore(rencana.k);
  simpanCacheCore(coreSesi);

  const kodeBayarJson = JSON.stringify({
    v: 1,
    orderId: coreSesi.orderId,
    metode: coreSesi.metode,
    grossAmount: coreSesi.grossAmount,
    kedaluwarsaPada: coreSesi.kedaluwarsaPada,
    qrString: coreSesi.qrString,
    qrUrl: coreSesi.qrUrl,
    deeplinkUrl: coreSesi.deeplinkUrl,
    bank: coreSesi.bank,
    vaNumber: coreSesi.vaNumber,
    billerCode: coreSesi.billerCode,
    billKey: coreSesi.billKey,
  });

  let hasil: SesiPembayaranCore | "lewat" | null;
  try {
    hasil = await PembayaranModel.dalamKunci<SesiPembayaranCore | "lewat">(pesananId, async (conn, k) => {
      periksaBisaDibayar(k);
      const b = k.bayar!;
      const sekarang = new Date();
      if (batasLewat(b.kedaluwarsa_pada, sekarang)) return "lewat";
      if (b.referensi === dilihat!.referensi) {
        const waktu = detikIni();
        try {
          await PembayaranModel.simpanSesi(conn, pesananId, {
            referensi: coreSesi.orderId,
            kodeBayar: kodeBayarJson,
            waktu,
          });
        } catch (err) {
          if ((err as { code?: unknown } | null)?.code === "ER_DATA_TOO_LONG") {
            await PembayaranModel.simpanSesi(conn, pesananId, {
              referensi: coreSesi.orderId,
              kodeBayar: `core:${coreSesi.metode}`,
              waktu,
            });
          } else {
            throw err;
          }
        }
        return coreSesi;
      }
      const lain = bacaSesiCoreTersimpan(b, sekarang, batasMenit);
      if (lain) return lain;
      throw new GalatPembayaran(PESAN_BAYAR.sedangDiperbarui, 409);
    });
  } catch (error) {
    if (error instanceof GalatPembayaran) {
      logger.info({ kode: o.kode, orderId: coreSesi.orderId, alasan: error.message }, "Transaksi Core API baru tidak disimpan karena pesanan berubah");
    }
    throw error;
  }

  if (!hasil) throw new GalatPembayaran("Pesanan tidak ditemukan.", 404);
  if (hasil === "lewat") {
    logger.info({ kode: o.kode, orderId: coreSesi.orderId }, "Transaksi Core API baru tidak disimpan karena batas bayar lewat");
    return tolakLewatBatas(pesananId);
  }
  if (hasil.baru) {
    logger.info({ kode: o.kode, orderId: coreSesi.orderId, metode: coreSesi.metode, percobaan: dilihat!.percobaan + 1 }, "Transaksi Midtrans Core API dibuat");
  }
  return hasil;
}

// ---------- Pembatalan oleh pembeli atau toko ----------

function periksaBisaDibatalkan(k: PesananDanBayar, oleh: "pembeli" | "toko"): void {
  const o = k.pesanan;
  if (o.status === "Dibatalkan") throw new GalatPembayaran(PESAN_BAYAR.sudahDibatalkan, 409);
  if (sudahDibayar(o.lunas, k.bayar?.status) && (oleh === "pembeli" || o.metode !== "COD")) {
    throw new GalatPembayaran(oleh === "toko" ? PESAN_BAYAR.sudahDibayarToko : PESAN_BAYAR.sudahDibayarPembeli, 409);
  }
  if (o.status !== "Baru") {
    throw new GalatPembayaran(oleh === "toko" ? `Pesanan berstatus ${o.status} tidak dapat dibatalkan.` : "Pesanan sudah diproses penjual, jadi tidak bisa dibatalkan.", 409);
  }
}

async function tutupHalamanSnap(pesananId: number, ref: string, kodeBayar: string | null): Promise<void> {
  const token = tokenDariRedirectUrl(kodeBayar);
  if (!token) return;
  try {
    await batalkanSesiSnap(token);
  } catch (error) {
    catatGalat(error, { pesananId, orderId: ref }, "Gagal menutup halaman Snap; pembayaran yang tetap masuk ditangkap penyapu");
  }
}

type SebabTetapTerbuka = Exclude<HasilAkhiri, "berakhir">;

async function batalkanDiMidtrans(pesananId: number, ref: string, oleh: "pembeli" | "toko"): Promise<SebabTetapTerbuka | null> {
  if (!konfigurasiMidtrans()) throw new GalatPembayaran(PESAN_BAYAR.belumDikonfigurasi, 503);
  const tolakBilaLunas = async (s: StatusMidtrans | null) => {
    if (!s || petakanStatusMidtrans(s.transaction_status, s.fraud_status) !== "berhasil") return;
    const keputusan = await terapkanHasil(pesananId, ref, s);
    if (keputusan?.lunas || keputusan?.status === "berhasil") {
      throw new GalatPembayaran(oleh === "toko" ? PESAN_BAYAR.sudahDibayarToko : PESAN_BAYAR.sudahDibayarPembeli, 409);
    }
  };
  const masihPending = (s: StatusMidtrans | null) => Boolean(s && petakanStatusMidtrans(s.transaction_status, s.fraud_status) === "menunggu");
  try {
    const s = await statusTransaksi(ref);
    await tolakBilaLunas(s);
    if (!masihPending(s)) return null;
    const hasil = await akhiriTransaksiPending(ref);
    if (hasil === "berakhir") return null;
    const s2 = await statusTransaksi(ref);
    await tolakBilaLunas(s2);
    if (!masihPending(s2)) return null;
    logger.warn({ pesananId, orderId: ref, sebab: hasil }, "Transaksi Midtrans masih pending setelah cancel/expire; pesanan tetap dibatalkan");
    return hasil;
  } catch (error) {
    if (!(error instanceof GalatMidtrans)) throw error;
    catatGalat(error, { pesananId, orderId: ref }, "Pembatalan transaksi Midtrans gagal");
    throw new GalatPembayaran(PESAN_BAYAR.gagalBatalMidtrans, 502);
  }
}

interface PercobaanDihentikan {
  ref: string;
  kodeBayar: string | null;
  tetapTerbuka: SebabTetapTerbuka | null;
}

async function setelahPembatalan(pesananId: number, oleh: "pembeli" | "toko", dihentikan: PercobaanDihentikan[]): Promise<void> {
  const perRef = new Map(dihentikan.map((p) => [p.ref, p]));
  for (const p of perRef.values()) await tutupHalamanSnap(pesananId, p.ref, p.kodeBayar);
  for (const p of perRef.values()) {
    if (!p.tetapTerbuka) continue;
    const sebab = p.tetapTerbuka === "akses_ditolak" ? "cancel/expire ditolak Midtrans (403)" : "cancel/expire tanpa perubahan";
    await catatAudit(null, "pembatalan_midtrans_ditolak", "pesanan", pesananId, `${p.ref} · dibatalkan ${oleh}: ${sebab}; transaksi pending berakhir saat expiry Snap, pembayaran yang masuk ditandai perlu refund`);
  }
}

const adalahDeadlock = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === "ER_LOCK_DEADLOCK";

async function ulangiBilaDeadlock<T>(fn: () => Promise<T>): Promise<T> {
  for (let ulang = 0; ; ulang++) {
    try {
      return await fn();
    } catch (error) {
      if (!adalahDeadlock(error) || ulang >= 2) throw error;
      logger.warn({ ulang: ulang + 1 }, "Deadlock saat membatalkan pesanan; transaksi diulang");
    }
  }
}

export async function batalkanPesanan(pesananId: number, oleh: "pembeli" | "toko"): Promise<void> {
  const dihentikan: PercobaanDihentikan[] = [];
  for (let ulang = 0; ulang < 3; ulang++) {
    const d = await PembayaranModel.baca(pesananId);
    if (!d) throw new GalatPembayaran("Pesanan tidak ditemukan.", 404);
    periksaBisaDibatalkan(d, oleh);
    const ref = percobaanTerbuka(d);
    if (ref) {
      const tetapTerbuka = await batalkanDiMidtrans(pesananId, ref, oleh);
      dihentikan.push({ ref, kodeBayar: d.bayar!.kode_bayar, tetapTerbuka });
    }

    const selesai = await ulangiBilaDeadlock(() =>
      PembayaranModel.dalamKunci(pesananId, async (conn, k) => {
        periksaBisaDibatalkan(k, oleh);
        if (percobaanTerbuka(k) !== ref) return false;
        return batalkanDalamTransaksi(conn, k.pesanan, "gagal");
      }),
    );
    if (selesai === null) throw new GalatPembayaran("Pesanan tidak ditemukan.", 404);
    if (selesai) {
      await setelahPembatalan(pesananId, oleh, dihentikan);
      return;
    }
  }
  throw new GalatPembayaran(PESAN_BAYAR.sedangDiperbarui, 409);
}

// ---------- Webhook dan halaman selesai ----------

export function pesananUntukOrderId(orderId: string): Promise<number | null> {
  return PembayaranModel.pesananUntukOrderId(orderId, kodeDariIdPercobaan(orderId));
}

export async function terapkanNotifikasi(pesananId: number, orderId: string): Promise<void> {
  const s = await statusTransaksi(orderId);
  if (s) await terapkanHasil(pesananId, orderId, s);
}

export async function ringkasanHalamanSelesai(orderId: string): Promise<RingkasanHalamanSelesai | null> {
  const pesananId = await pesananUntukOrderId(orderId);
  if (!pesananId) return null;
  let midtransBermasalah = false;
  try {
    await sinkronkanSekali(pesananId, 3_000, orderId);
  } catch (error) {
    catatGalat(error, { pesananId, orderId }, "Sinkron untuk halaman selesai gagal; status tersimpan ditampilkan");
    midtransBermasalah = error instanceof GalatMidtrans;
  }
  if (!midtransBermasalah) {
    try {
      await kedaluwarsakanJikaLewat(pesananId);
    } catch (error) {
      catatGalat(error, { pesananId }, "Pemeriksaan batas bayar gagal; dicoba lagi nanti");
    }
  }
  const d = await PembayaranModel.baca(pesananId);
  if (!d?.bayar) return null;
  return {
    kode: d.pesanan.kode,
    status: d.bayar.status,
    statusPesanan: d.pesanan.status,
    perluRefund: Boolean(d.bayar.perlu_refund),
    bisaBayarLagi: bisaDibayarOnline(d.bayar, d.pesanan),
  };
}

// ---------- Penyapu berkala ----------

export interface HasilSapu {
  disinkron: number;
  dicekUlang: number;
  dibatalkan: number;
  galat: number;
}

async function cekUlangTanpaBatas(kini: number, sinkronSebelum: Date): Promise<number[]> {
  const batasMenit = batasBayarMenit();
  const sejak = new Date(kini - batasMenit * 60_000 - CEK_BATAL_SETELAH_BATAS_MS - 60_000);
  const kandidat = await PembayaranModel.perluCekSetelahBatalTanpaBatas(PENYAPU_BATAS * 10, sejak, sinkronSebelum);
  return kandidat
    .filter((c) => perluCekUlangTanpaBatas(c.referensi, batasMenit, CEK_BATAL_SETELAH_BATAS_MS, kini))
    .slice(0, PENYAPU_BATAS)
    .map((c) => c.pesananId);
}

export async function sapuPembayaran(): Promise<HasilSapu> {
  const jumlah: HasilSapu = { disinkron: 0, dicekUlang: 0, dibatalkan: 0, galat: 0 };
  if (konfigurasiMidtrans()) {
    for (const id of await PembayaranModel.perluSinkron(PENYAPU_BATAS, new Date(Date.now() - PENYAPU_MS))) {
      try {
        await sinkronkanSekali(id, PENYAPU_MS);
        jumlah.disinkron++;
      } catch (error) {
        jumlah.galat++;
        catatGalat(error, { pesananId: id }, "Penyapu: sinkron pembayaran gagal");
      }
    }
    const kini = Date.now();
    const sinkronSebelum = new Date(kini - CEK_BATAL_JEDA_MS);
    const cekUlang = await PembayaranModel.perluCekSetelahBatal(PENYAPU_BATAS, new Date(kini - CEK_BATAL_SETELAH_BATAS_MS), sinkronSebelum);
    try {
      cekUlang.push(...(await cekUlangTanpaBatas(kini, sinkronSebelum)));
    } catch (error) {
      jumlah.galat++;
      catatGalat(error, {}, "Penyapu: daftar pesanan lama tanpa batas bayar yang dibatalkan gagal dibaca");
    }
    for (const id of cekUlang) {
      try {
        await sinkronkanSekali(id, CEK_BATAL_JEDA_MS);
        jumlah.dicekUlang++;
      } catch (error) {
        jumlah.galat++;
        catatGalat(error, { pesananId: id }, "Penyapu: cek ulang pembayaran pesanan yang dibatalkan gagal");
      }
    }
  }
  for (const id of await PembayaranModel.lewatBatas(PENYAPU_BATAS, new Date())) {
    try {
      if (await kedaluwarsakanJikaLewat(id)) jumlah.dibatalkan++;
    } catch (error) {
      jumlah.galat++;
      catatGalat(error, { pesananId: id }, "Penyapu: pembatalan pesanan lewat batas bayar gagal");
    }
  }
  return jumlah;
}

export function mulaiPenyapuPembayaran(): () => void {
  let berjalan = false;
  const sapu = async () => {
    if (berjalan) return;
    berjalan = true;
    try {
      const jumlah = await sapuPembayaran();
      if (jumlah.disinkron || jumlah.dicekUlang || jumlah.dibatalkan || jumlah.galat) logger.info(jumlah, "Penyapu pembayaran selesai");
    } catch (error) {
      catatGalat(error, {}, "Penyapu pembayaran gagal");
    } finally {
      berjalan = false;
    }
  };
  const timer = setInterval(() => void sapu(), PENYAPU_MS);
  timer.unref();
  return () => clearInterval(timer);
}