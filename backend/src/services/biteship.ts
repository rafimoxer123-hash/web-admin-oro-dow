import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";
import { kunciBiteship } from "../config";
import type { DriverKurir, KurirKode, LayananKurir, RiwayatKurir, TarifKurir, Titik } from "../types/kurir";
import { adalahKurir, adalahLayanan, estimasiBiteship, namaLayananKurir, statusKurirValid } from "./kurirStatus";
import { logger } from "./logger";

// Klien Biteship (https://api.biteship.com), agregator kurir yang mencakup GoSend (gojek) dan GrabExpress (grab).
// Kunci API hanya dipakai di server, tidak pernah dikirim ke klien maupun ditulis ke log; klien hanya menerima
// pesan galat yang ramah. Dokumentasi: https://biteship.com/id/docs/api

const URL_BITESHIP = "https://api.biteship.com";
const BATAS_WAKTU_MS = 10_000;
/** Perkiraan berat satu porsi makanan/minuman (gram) untuk tarif dan pemesanan kurir. */
export const BERAT_PER_ITEM_GRAM = 300;

/** Galat yang aman ditampilkan ke pengguna (status HTTP untuk balasan backend). */
export class GalatBiteship extends Error {
  constructor(
    message: string,
    public status = 502,
    /** Status HTTP balasan Biteship (0 bila Biteship tidak bisa dihubungi) */
    public statusHulu = 0,
  ) {
    super(message);
  }
}

const PESAN_BELUM_DIATUR = "Fitur kurir belum diaktifkan di server.";
const PESAN_GAGAL = "Layanan kurir (Biteship) sedang bermasalah. Coba lagi beberapa saat lagi.";
const PESAN_KUNCI = "Server pasar ditolak oleh layanan kurir (kunci API Biteship tidak valid). Hubungi pengelola pasar.";
const PESAN_SALDO = "Saldo layanan kurir pasar tidak cukup untuk memanggil kurir. Hubungi pengelola pasar.";

export const biteshipAktif = () => kunciBiteship() !== null;

function kunciAtauGagal(): string {
  const kunci = kunciBiteship();
  if (!kunci) throw new GalatBiteship(PESAN_BELUM_DIATUR, 503);
  return kunci;
}

/** Menyamarkan kunci bila sampai ikut di isi balasan sebelum dicatat. */
const samarkan = (teks: string, kunci: string) => teks.split(kunci).join("[REDACTED]").slice(0, 1000);

function galatDariBalasan(status: number, data: Record<string, unknown> | null): GalatBiteship {
  if (status === 401 || status === 403) return new GalatBiteship(PESAN_KUNCI, 502, status);
  const pesan = typeof data?.error === "string" ? data.error : typeof data?.message === "string" ? data.message : "";
  if (/balance|saldo/i.test(pesan)) return new GalatBiteship(PESAN_SALDO, 502, status);
  return new GalatBiteship(PESAN_GAGAL, 502, status);
}

/**
 * Memanggil Biteship dengan batas waktu 10 detik. Balasan non-2xx atau `success: false` dicatat di log
 * (status dan isi, tanpa kunci) lalu diubah menjadi GalatBiteship.
 */
async function panggilBiteship(layanan: string, jalur: string, method: "GET" | "POST", body?: unknown): Promise<Record<string, unknown>> {
  const kunci = kunciAtauGagal();
  const pengendali = new AbortController();
  const timer = setTimeout(() => pengendali.abort(), BATAS_WAKTU_MS);
  try {
    const res = await fetch(`${URL_BITESHIP}${jalur}`, {
      method,
      headers: { Authorization: kunci, "Content-Type": "application/json", Accept: "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: pengendali.signal,
    });
    const isiTeks = await res.text();
    let data: Record<string, unknown> | null = null;
    try {
      const json = JSON.parse(isiTeks) as unknown;
      if (json && typeof json === "object" && !Array.isArray(json)) data = json as Record<string, unknown>;
    } catch {
      // ditangani di bawah sebagai balasan yang tidak valid
    }
    if (!res.ok || !data || data.success === false) {
      const tingkat = res.status === 401 || res.status === 403 ? "error" : "warn";
      logger[tingkat]({ layanan, status: res.status, body: samarkan(isiTeks, kunci) }, "Biteship menolak permintaan (periksa BITESHIP_API_KEY, saldo, dan data alamat)");
      throw galatDariBalasan(res.status, data);
    }
    return data;
  } catch (error) {
    if (error instanceof GalatBiteship) throw error;
    if (pengendali.signal.aborted) {
      logger.warn({ layanan, batasMs: BATAS_WAKTU_MS }, "Biteship tidak merespons tepat waktu");
      throw new GalatBiteship("Layanan kurir tidak merespons. Coba lagi sebentar.");
    }
    // Hanya pesan dan kode jaringan yang dicatat; header (yang memuat kunci) tidak ikut
    const sebab = (error as { cause?: { code?: string } }).cause?.code;
    logger.warn({ layanan, pesan: (error as Error).message, sebab }, "Gagal menghubungi Biteship");
    throw new GalatBiteship(PESAN_GAGAL);
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Bentuk data ----------

export interface ItemBiteship {
  name: string;
  description: string;
  category: "food_and_drink";
  value: number;
  quantity: number;
  weight: number;
}

/** Item pesanan dalam format Biteship: kategori makanan/minuman, nilai = harga satuan, berat 300 gram per porsi. */
export function itemBiteship(items: { nama: string; qty: number; harga: number }[]): ItemBiteship[] {
  return items.map((i) => ({
    name: i.nama.slice(0, 100),
    description: "Makanan/minuman pasar",
    category: "food_and_drink",
    value: Math.max(0, Math.round(i.harga)),
    quantity: Math.max(1, Math.round(i.qty)),
    weight: BERAT_PER_ITEM_GRAM,
  }));
}

export interface KontakBiteship {
  nama: string;
  /** Hanya angka berawalan 0 (lihat teleponBiteship) */
  telepon: string;
  alamat: string;
  catatan: string;
  titik: Titik;
}

export interface DataOrderBiteship {
  /** Unik per percobaan, mis. "ORD-1032-1733123456789" */
  referensi: string;
  asal: KontakBiteship;
  tujuan: KontakBiteship;
  kurir: KurirKode;
  layanan: LayananKurir;
  items: ItemBiteship[];
  catatanOrder: string;
}

/** Order Biteship yang sudah diringkas (field yang tidak ada di balasan bernilai null). */
export interface OrderBiteship {
  id: string;
  status: string;
  harga: number | null;
  nomorResi: string | null;
  trackingId: string | null;
  linkLacak: string | null;
  driver: DriverKurir | null;
  /** Dari courier.history; null bila balasan tidak memuat riwayat */
  riwayat: RiwayatKurir[] | null;
}

const teks = (v: unknown, maks = 500): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, maks) : null);
const angka = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
const kodePos = (alamat: string): number | null => {
  const cocok = alamat.match(/\b(\d{5})\b(?!.*\b\d{5}\b)/);
  return cocok ? Number(cocok[1]) : null;
};

/** Tarif GoSend/GrabExpress dari `pricing` balasan Biteship; layanan lain diabaikan, kurir+layanan ganda diambil yang pertama. */
export function tarifDariBalasan(pricing: unknown): TarifKurir[] {
  if (!Array.isArray(pricing)) return [];
  const hasil: TarifKurir[] = [];
  for (const p of pricing as Record<string, unknown>[]) {
    const kurir = p?.courier_code ?? p?.company;
    const layanan = p?.courier_service_code ?? p?.type;
    const harga = angka(p?.price);
    if (!adalahKurir(kurir) || !adalahLayanan(layanan) || harga === null) continue;
    if (hasil.some((t) => t.kurir === kurir && t.layanan === layanan)) continue;
    hasil.push({ kurir, layanan, namaLayanan: namaLayananKurir(kurir, layanan), harga, estimasi: estimasiBiteship(p.shipment_duration_range, p.shipment_duration_unit, p.duration) });
  }
  return hasil;
}

/** Driver dari field kurir Biteship; null bila belum ada satu pun datanya. */
export function driverDari(nama: unknown, telepon: unknown, plat: unknown, foto: unknown): DriverKurir | null {
  const d: DriverKurir = { nama: teks(nama, 120), telepon: teks(telepon, 30), plat: teks(plat, 30), foto: teks(foto, 500) };
  return d.nama || d.telepon || d.plat || d.foto ? d : null;
}

/** Riwayat status dari courier.history (urut waktu, status berurutan yang sama digabung); null bila tidak ada. */
export function riwayatDariHistory(history: unknown): RiwayatKurir[] | null {
  if (!Array.isArray(history)) return null;
  const daftar = (history as Record<string, unknown>[])
    .map((h) => ({ status: h?.status, waktu: typeof h?.updated_at === "string" ? new Date(h.updated_at) : null }))
    .filter((h): h is { status: string; waktu: Date } => statusKurirValid(h.status) && h.waktu !== null && !Number.isNaN(h.waktu.getTime()))
    .sort((a, b) => a.waktu.getTime() - b.waktu.getTime());
  const hasil: RiwayatKurir[] = [];
  for (const h of daftar) {
    if (hasil.at(-1)?.status !== h.status) hasil.push({ status: h.status, waktu: h.waktu.toISOString() });
  }
  return hasil.length > 0 ? hasil : null;
}

/** Meringkas balasan create/retrieve order Biteship. */
export function orderDariBalasan(data: Record<string, unknown>): OrderBiteship {
  const courier = (data.courier && typeof data.courier === "object" ? data.courier : {}) as Record<string, unknown>;
  const id = teks(data.id, 64);
  const status = statusKurirValid(data.status) ? data.status : null;
  if (!id || !status) throw new GalatBiteship(PESAN_GAGAL);
  return {
    id,
    status,
    harga: angka(data.price),
    nomorResi: teks(courier.waybill_id, 80),
    trackingId: teks(courier.tracking_id, 80),
    linkLacak: teks(courier.link, 500),
    driver: driverDari(courier.driver_name ?? courier.name, courier.driver_phone ?? courier.phone, courier.driver_plate_number, courier.driver_photo_url),
    riwayat: riwayatDariHistory(courier.history),
  };
}

// ---------- Panggilan API ----------

/** Tarif GoSend dan GrabExpress (instant, same_day, instant_car) berdasarkan koordinat asal dan tujuan. */
export async function tarifBiteship(asal: Titik, tujuan: Titik, items: ItemBiteship[]): Promise<TarifKurir[]> {
  const data = await panggilBiteship("rates", "/v1/rates/couriers", "POST", {
    origin_latitude: asal.lat,
    origin_longitude: asal.lng,
    destination_latitude: tujuan.lat,
    destination_longitude: tujuan.lng,
    couriers: "gojek,grab",
    items,
  });
  return tarifDariBalasan(data.pricing);
}

/** Memesan kurir sekarang juga (delivery_type "now"). Ongkos ditagihkan ke saldo akun Biteship pasar. */
export async function buatOrderBiteship(d: DataOrderBiteship): Promise<OrderBiteship> {
  const posAsal = kodePos(d.asal.alamat);
  const posTujuan = kodePos(d.tujuan.alamat);
  const data = await panggilBiteship("orders:create", "/v1/orders", "POST", {
    shipper_contact_name: d.asal.nama,
    shipper_contact_phone: d.asal.telepon,
    origin_contact_name: d.asal.nama,
    origin_contact_phone: d.asal.telepon,
    origin_address: d.asal.alamat,
    origin_note: d.asal.catatan,
    origin_coordinate: { latitude: d.asal.titik.lat, longitude: d.asal.titik.lng },
    ...(posAsal ? { origin_postal_code: posAsal } : {}),
    destination_contact_name: d.tujuan.nama,
    destination_contact_phone: d.tujuan.telepon,
    destination_address: d.tujuan.alamat,
    destination_note: d.tujuan.catatan,
    destination_coordinate: { latitude: d.tujuan.titik.lat, longitude: d.tujuan.titik.lng },
    ...(posTujuan ? { destination_postal_code: posTujuan } : {}),
    courier_company: d.kurir,
    courier_type: d.layanan,
    delivery_type: "now",
    order_note: d.catatanOrder,
    reference_id: d.referensi,
    items: d.items,
  });
  return orderDariBalasan(data);
}

/** Status terbaru satu order (dipakai saat webhook tidak bisa menjangkau server, mis. di localhost). */
export async function ambilOrderBiteship(id: string): Promise<OrderBiteship> {
  const data = await panggilBiteship("orders:retrieve", `/v1/orders/${encodeURIComponent(id)}`, "GET");
  return orderDariBalasan(data);
}

/** Membatalkan order (hanya bisa sebelum kurir mengambil barang). */
export async function batalkanOrderBiteship(id: string, alasan: string): Promise<void> {
  await panggilBiteship("orders:cancel", `/v1/orders/${encodeURIComponent(id)}/cancel`, "POST", {
    cancellation_reason_code: "others",
    cancellation_reason: alasan.slice(0, 200),
  });
}

// ---------- Webhook ----------

export type HasilCekWebhook = "valid" | "tanpa_rahasia" | "belum_diatur" | "ditolak";

/**
 * Memeriksa header rahasia webhook (nama header dan nilainya diatur sama di dashboard Biteship).
 * Tanpa pengaturan: "tanpa_rahasia" (diterima, khusus pengembangan) atau "belum_diatur" di production.
 */
export function cekHeaderWebhook(headers: IncomingHttpHeaders, namaHeader: string | null, rahasia: string | null, produksi: boolean): HasilCekWebhook {
  if (!namaHeader || !rahasia) return produksi ? "belum_diatur" : "tanpa_rahasia";
  const mentah = headers[namaHeader.toLowerCase()];
  const nilai = Array.isArray(mentah) ? mentah[0] : mentah;
  if (typeof nilai !== "string" || nilai.length === 0) return "ditolak";
  // Dibandingkan lewat hash agar panjangnya selalu sama dan waktu perbandingan tidak membocorkan isi rahasia
  const a = createHash("sha256").update(nilai).digest();
  const b = createHash("sha256").update(rahasia).digest();
  return timingSafeEqual(a, b) ? "valid" : "ditolak";
}

/**
 * Isi webhook sebagai objek; null bila kosong (ping pendaftaran webhook dari Biteship tidak berisi apa pun),
 * "tidak_valid" bila bukan objek JSON. Menerima Buffer (express.raw), string, atau objek yang sudah diurai.
 */
export function bacaIsiWebhook(body: unknown): Record<string, unknown> | null | "tidak_valid" {
  let isi: unknown = body;
  if (Buffer.isBuffer(body) || typeof body === "string") {
    const mentah = (Buffer.isBuffer(body) ? body.toString("utf8") : body).trim();
    if (!mentah) return null;
    try {
      isi = JSON.parse(mentah) as unknown;
    } catch {
      return "tidak_valid";
    }
  }
  if (isi === undefined || isi === null) return null;
  if (typeof isi !== "object" || Array.isArray(isi)) return "tidak_valid";
  return Object.keys(isi).length === 0 ? null : (isi as Record<string, unknown>);
}

export interface DataWebhook {
  event: string;
  orderId: string | null;
  status: string | null;
  harga: number | null;
  nomorResi: string | null;
  trackingId: string | null;
  linkLacak: string | null;
  driver: DriverKurir | null;
  /** Waktu perubahan dari Biteship bila ada dan valid */
  waktu: Date | null;
}

/** Field yang dipakai dari event order.status, order.price, dan order.waybill_id. */
export function dataWebhook(isi: Record<string, unknown>): DataWebhook {
  const waktuMentah = typeof isi.updated_at === "string" ? new Date(isi.updated_at) : null;
  return {
    event: typeof isi.event === "string" ? isi.event : "",
    orderId: teks(isi.order_id, 64),
    status: statusKurirValid(isi.status) ? isi.status : null,
    harga: angka(isi.price ?? isi.order_price),
    nomorResi: teks(isi.courier_waybill_id, 80),
    trackingId: teks(isi.courier_tracking_id, 80),
    linkLacak: teks(isi.courier_link, 500),
    driver: driverDari(isi.courier_driver_name, isi.courier_driver_phone, isi.courier_driver_plate_number, isi.courier_driver_photo_url),
    waktu: waktuMentah && !Number.isNaN(waktuMentah.getTime()) ? waktuMentah : null,
  };
}
