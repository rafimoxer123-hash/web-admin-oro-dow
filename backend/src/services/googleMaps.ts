import { batasHarianGeo, infoPasar, kunciMapsServer } from "../config";
import { logger } from "./logger";

// Panggilan ke Google Maps Platform dari server: Places API (New) untuk saran & detail alamat,
// Geocoding API untuk alamat dari titik peta. Kunci server tidak pernah dikirim ke klien
// maupun ditulis ke log; klien hanya menerima pesan galat yang ramah.

/** Galat yang aman ditampilkan ke pengguna (status HTTP untuk balasan backend). */
export class GalatMaps extends Error {
  constructor(
    message: string,
    public status = 502,
    /** Kode galat untuk klien (dikirim sebagai `code`), mis. "GEO_DAILY_LIMIT". */
    public kode?: string,
    /** Detik sampai boleh dicoba lagi (dikirim sebagai header Retry-After). */
    public cobaLagiDetik?: number,
  ) {
    super(message);
  }
}

export interface SaranTempat {
  placeId: string;
  mainText: string;
  secondaryText: string;
}

export interface DetailTempat {
  placeId: string;
  /** Selalu "" agar detail tempat ditagih sebagai SKU Essentials (lihat FIELD_DETAIL_TEMPAT). */
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface HasilReverse {
  address: string;
  lat: number;
  lng: number;
}

const BATAS_WAKTU_MS = 10_000;
const MAKS_SARAN = 5;
/** Radius bias pencarian di sekitar pembeli/pasar (meter; batas Google 50.000). */
const RADIUS_BIAS_M = 30_000;
/** Google membatasi session token Places maksimal 36 karakter. */
const MAKS_SESI_GOOGLE = 36;

const PESAN_BELUM_DIATUR = "Pencarian alamat belum dikonfigurasi di server.";
const PESAN_GAGAL = "Layanan peta sedang bermasalah. Coba lagi beberapa saat lagi.";

export const mapsServerAktif = () => kunciMapsServer() !== null;

function kunciAtauGagal(): string {
  const kunci = kunciMapsServer();
  if (!kunci) throw new GalatMaps(PESAN_BELUM_DIATUR, 503);
  return kunci;
}

// ---------- Batas harian (pengaman tagihan) ----------

/** Endpoint /api/geo/* yang masing-masing memanggil satu API Google berbayar. */
type EndpointGeo = "autocomplete" | "place" | "reverse";

const PESAN_BATAS_HARIAN = "Pencarian alamat otomatis sudah mencapai batas hari ini. Ketik alamat secara manual atau coba lagi besok.";

const jumlahNol = (): Record<EndpointGeo, number> => ({ autocomplete: 0, place: 0, reverse: 0 });

/**
 * Jumlah panggilan ke Google per endpoint pada satu tanggal UTC, untuk seluruh proses backend.
 * Hanya di memori: ter-reset saat server restart dan tidak dibagi antar-instance, jadi kuota di
 * Google Cloud Console tetap menjadi batas kerasnya.
 */
const pemakaianHarian = { tanggalUtc: "", jumlah: jumlahNol(), sudahDicatat: new Set<EndpointGeo>() };

/**
 * Mencatat satu panggilan ke Google untuk `endpoint` (dipanggil tepat sebelum memanggil Google, jadi
 * permintaan yang ditolak validasi atau tanpa kunci tidak dihitung). Bila batas GEO_DAILY_LIMIT hari ini
 * sudah tercapai, melempar GalatMaps 429 dengan Retry-After sampai pergantian hari UTC.
 */
function pakaiJatahHarian(endpoint: EndpointGeo) {
  const sekarang = new Date();
  const tanggalUtc = sekarang.toISOString().slice(0, 10);
  if (pemakaianHarian.tanggalUtc !== tanggalUtc) {
    pemakaianHarian.tanggalUtc = tanggalUtc;
    pemakaianHarian.jumlah = jumlahNol();
    pemakaianHarian.sudahDicatat.clear();
  }

  const batas = batasHarianGeo();
  if (pemakaianHarian.jumlah[endpoint] < batas) {
    pemakaianHarian.jumlah[endpoint] += 1;
    return;
  }
  // Dicatat sekali per endpoint per hari agar log tidak banjir saat endpoint terus dipanggil
  if (!pemakaianHarian.sudahDicatat.has(endpoint)) {
    pemakaianHarian.sudahDicatat.add(endpoint);
    logger.error({ endpoint, batas, tanggalUtc }, "Batas harian /api/geo tercapai; permintaan ke Google ditolak sampai pergantian hari UTC (periksa GEO_DAILY_LIMIT dan kemungkinan penyalahgunaan)");
  }
  const tengahMalamUtc = Date.UTC(sekarang.getUTCFullYear(), sekarang.getUTCMonth(), sekarang.getUTCDate() + 1);
  throw new GalatMaps(PESAN_BATAS_HARIAN, 429, "GEO_DAILY_LIMIT", Math.ceil((tengahMalamUtc - sekarang.getTime()) / 1000));
}

/** Menyamarkan kunci bila sampai ikut di isi balasan Google sebelum dicatat. */
const samarkan = (teks: string, kunci: string) => teks.split(kunci).join("[REDACTED]").slice(0, 1000);

/**
 * Memanggil Google dengan batas waktu 10 detik. Balasan non-2xx dicatat di log server
 * (status dan isi, tanpa kunci) lalu diubah menjadi GalatMaps; `petaStatus` boleh memetakan
 * status tertentu (mis. 404) ke galat yang lebih spesifik.
 */
async function panggilGoogle(layanan: string, url: string, init: RequestInit, kunci: string, petaStatus?: (status: number) => GalatMaps | null): Promise<unknown> {
  const pengendali = new AbortController();
  const timer = setTimeout(() => pengendali.abort(), BATAS_WAKTU_MS);
  try {
    const res = await fetch(url, { ...init, signal: pengendali.signal });
    const teks = await res.text();
    if (!res.ok) {
      logger.warn({ layanan, status: res.status, body: samarkan(teks, kunci) }, "Google Maps menolak permintaan (periksa API key, API yang diaktifkan, dan billing)");
      throw petaStatus?.(res.status) ?? new GalatMaps(PESAN_GAGAL);
    }
    try {
      return JSON.parse(teks) as unknown;
    } catch {
      logger.warn({ layanan, status: res.status, body: samarkan(teks, kunci) }, "Balasan Google Maps bukan JSON");
      throw new GalatMaps(PESAN_GAGAL);
    }
  } catch (error) {
    if (error instanceof GalatMaps) throw error;
    if (pengendali.signal.aborted) {
      logger.warn({ layanan, batasMs: BATAS_WAKTU_MS }, "Google Maps tidak merespons tepat waktu");
      throw new GalatMaps("Layanan peta tidak merespons. Coba lagi sebentar.");
    }
    // Hanya pesan dan kode jaringan yang dicatat; URL (yang bisa memuat kunci) tidak ikut
    const sebab = (error as { cause?: { code?: string } }).cause?.code;
    logger.warn({ layanan, pesan: (error as Error).message, sebab }, "Gagal menghubungi Google Maps");
    throw new GalatMaps(PESAN_GAGAL);
  } finally {
    clearTimeout(timer);
  }
}

const teksDari = (v: unknown): string => (typeof v === "string" ? v : "");
const bulat6 = (n: number) => Math.round(n * 1e6) / 1e6;
const sesiGoogle = (sesi: string | null) => (sesi ? sesi.slice(0, MAKS_SESI_GOOGLE) : null);

/** Saran alamat saat pembeli mengetik (maks. 5), dibiaskan ke sekitar titik pembeli atau pasar. */
export async function saranAlamat(input: string, sesi: string | null, lat: number | null, lng: number | null): Promise<SaranTempat[]> {
  const kunci = kunciAtauGagal();
  const pasar = infoPasar();
  const tokenSesi = sesiGoogle(sesi);
  const body = {
    input,
    ...(tokenSesi ? { sessionToken: tokenSesi } : {}),
    languageCode: "id",
    regionCode: "id",
    includedRegionCodes: ["id"],
    locationBias: { circle: { center: { latitude: lat ?? pasar.lat, longitude: lng ?? pasar.lng }, radius: RADIUS_BIAS_M } },
  };
  pakaiJatahHarian("autocomplete");
  const data = (await panggilGoogle("places:autocomplete", "https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": kunci },
    body: JSON.stringify(body),
  }, kunci)) as { suggestions?: { placePrediction?: Record<string, unknown> }[] };

  const hasil: SaranTempat[] = [];
  for (const saran of data.suggestions ?? []) {
    const p = saran.placePrediction as
      | { placeId?: unknown; text?: { text?: unknown }; structuredFormat?: { mainText?: { text?: unknown }; secondaryText?: { text?: unknown } } }
      | undefined;
    const placeId = teksDari(p?.placeId);
    const mainText = teksDari(p?.structuredFormat?.mainText?.text) || teksDari(p?.text?.text);
    if (!placeId || !mainText) continue;
    hasil.push({ placeId, mainText, secondaryText: teksDari(p?.structuredFormat?.secondaryText?.text) });
    if (hasil.length >= MAKS_SARAN) break;
  }
  return hasil;
}

/**
 * Field mask detail tempat: hanya kolom SKU "Place Details Essentials" (id, formattedAddress, location).
 * displayName sengaja tidak diminta karena masuk SKU Pro (tarif lebih mahal, kuota gratis lebih kecil)
 * padahal nama tempat sudah ada di teks saran (mainText) yang ditampilkan aplikasi.
 */
const FIELD_DETAIL_TEMPAT = "id,formattedAddress,location";

/**
 * Detail satu tempat hasil saran: alamat lengkap dan koordinat. Menutup sesi pencarian.
 * `name` selalu kosong (lihat FIELD_DETAIL_TEMPAT); aplikasi memakai mainText saran sebagai nama.
 */
export async function detailTempat(placeId: string, sesi: string | null): Promise<DetailTempat> {
  const kunci = kunciAtauGagal();
  const params = new URLSearchParams({ languageCode: "id", regionCode: "id" });
  const tokenSesi = sesiGoogle(sesi);
  if (tokenSesi) params.set("sessionToken", tokenSesi);
  pakaiJatahHarian("place");
  const data = (await panggilGoogle(
    "places:details",
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?${params}`,
    { method: "GET", headers: { "X-Goog-Api-Key": kunci, "X-Goog-FieldMask": FIELD_DETAIL_TEMPAT } },
    kunci,
    (status) => (status === 404 ? new GalatMaps("Tempat tidak ditemukan. Coba cari alamat lagi.", 404) : null),
  )) as { id?: unknown; formattedAddress?: unknown; location?: { latitude?: unknown; longitude?: unknown } };

  const lat = data.location?.latitude;
  const lng = data.location?.longitude;
  const address = teksDari(data.formattedAddress);
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng) || !address) {
    throw new GalatMaps("Lokasi tempat ini tidak tersedia. Pilih saran lain atau tandai di peta.", 404);
  }
  return { placeId: teksDari(data.id) || placeId, name: "", address, lat: bulat6(lat), lng: bulat6(lng) };
}

/** Alamat dari titik yang dipilih di peta; koordinat yang dikembalikan tetap titik pilihan pembeli. */
export async function alamatDariTitik(lat: number, lng: number): Promise<HasilReverse> {
  const kunci = kunciAtauGagal();
  const params = new URLSearchParams({ latlng: `${lat},${lng}`, language: "id", key: kunci });
  pakaiJatahHarian("reverse");
  const data = (await panggilGoogle("geocode:reverse", `https://maps.googleapis.com/maps/api/geocode/json?${params}`, { method: "GET" }, kunci)) as {
    status?: unknown;
    error_message?: unknown;
    results?: { formatted_address?: unknown; types?: unknown }[];
  };

  // Geocoding API membalas HTTP 200 juga untuk galat; status sebenarnya ada di isi balasan
  if (data.status === "ZERO_RESULTS") throw new GalatMaps("Alamat untuk titik ini tidak ditemukan. Geser penanda sedikit atau ketik alamat.", 404);
  if (data.status !== "OK") {
    logger.warn({ layanan: "geocode:reverse", status: data.status, pesan: samarkan(teksDari(data.error_message), kunci) }, "Google Maps menolak permintaan (periksa API key, API yang diaktifkan, dan billing)");
    throw new GalatMaps(PESAN_GAGAL);
  }

  // Hasil pertama, kecuali berupa plus code (mis. "3JHH+G8 ...") bila ada alamat yang lebih jelas
  const hasil = data.results ?? [];
  const bukanPlusCode = hasil.find((r) => !(Array.isArray(r.types) && r.types.includes("plus_code")) && teksDari(r.formatted_address));
  const address = teksDari((bukanPlusCode ?? hasil[0])?.formatted_address);
  if (!address) throw new GalatMaps("Alamat untuk titik ini tidak ditemukan. Geser penanda sedikit atau ketik alamat.", 404);
  return { address, lat: bulat6(lat), lng: bulat6(lng) };
}
