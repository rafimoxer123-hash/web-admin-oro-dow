import { detikLangkahSimulasi, infoPasar, kunciBiteship, modeKurir } from "../config";
import { PengirimanModel, type KonteksPesananRow, type PengirimanRow, type PerubahanPengiriman } from "../models/pengirimanModel";
import type { DriverKurir, InfoKurir, KurirKode, LayananKurir, ModeKurir, PengirimanDto, RiwayatKurir, TarifKurir, Titik } from "../types/kurir";
import { teleponBiteship } from "../utils/telepon";
import { ambilOrderBiteship, batalkanOrderBiteship, buatOrderBiteship, dataWebhook, GalatBiteship, itemBiteship, tarifBiteship, type OrderBiteship } from "./biteship";
import { ALASAN_KURIR, alasanTidakBisaPanggil, labelStatusKurir, namaLayananKurir, statusKurirAktif, statusKurirBisaDibatalkan, tahapKurir, urutkanTarif } from "./kurirStatus";
import { jarakKm, JARAK_MAKS_SIMULASI_KM, majukanSimulasi, tarifSimulasi } from "./kurirSimulasi";
import { logger } from "./logger";
import { bisaDiprosesToko } from "./pembayaranStatus";

// Logika fitur kurir on-demand: pedagang yang tidak bisa mengantar sendiri memanggil GoSend/GrabExpress lewat
// Biteship (mode "biteship"), atau kurir simulasi tanpa panggilan keluar saat pengembangan (mode "simulasi").
// Titik jemput = koordinat pasar (PASAR_*) + identitas lapak; titik antar = alamat dan titik peta pesanan.

/** Galat yang aman ditampilkan ke pedagang (status HTTP untuk balasan backend). */
export class GalatKurir extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Data Biteship pengiriman aktif dianggap basi setelah 30 detik dan disegarkan saat dibaca (webhook tidak menjangkau localhost). */
const BASI_MS = 30_000;

/** Waktu sekarang dibulatkan ke detik, sama dengan presisi kolom DATETIME. */
const detikIni = () => new Date(Math.floor(Date.now() / 1000) * 1000);

interface KonteksPesanan {
  id: number;
  kode: string;
  status: string;
  metode: string;
  lunas: boolean;
  /** Pesanan non-COD yang pembayaran online-nya belum lunas: kurir belum boleh dipanggil */
  belumDibayar: boolean;
  pembeli: string;
  alamat: string | null;
  lat: number | null;
  lng: number | null;
  catatan: string | null;
  teleponPembeli: string | null;
  teleponJemput: string | null;
  toko: { nama: string; lokasi: string };
}

function konteksDari(r: KonteksPesananRow): KonteksPesanan {
  return {
    id: r.id,
    kode: r.kode,
    status: r.status,
    metode: r.metode,
    lunas: Boolean(r.lunas),
    belumDibayar: !bisaDiprosesToko(r.metode, r.lunas, r.status_bayar),
    pembeli: r.pembeli,
    alamat: r.alamat?.trim() || null,
    lat: r.alamat_lat === null ? null : Number(r.alamat_lat),
    lng: r.alamat_lng === null ? null : Number(r.alamat_lng),
    catatan: r.catatan?.trim() || null,
    teleponPembeli: teleponBiteship(r.telepon_pembeli),
    // Telepon toko lebih dulu; bila kosong atau tidak valid, telepon akun pedagangnya
    teleponJemput: teleponBiteship(r.telepon_toko) ?? teleponBiteship(r.telepon_pedagang),
    toko: { nama: r.toko_nama, lokasi: r.toko_lokasi },
  };
}

async function konteksAtau404(tokoId: number, kode: string): Promise<KonteksPesanan> {
  const r = await PengirimanModel.konteksPesanan(tokoId, kode);
  if (!r) throw new GalatKurir("Pesanan tidak ditemukan.", 404);
  return konteksDari(r);
}

const titikPasar = (): Titik => {
  const p = infoPasar();
  return { lat: p.lat, lng: p.lng };
};

/** Riwayat ditambah satu status bila berbeda dari status terakhir. */
function tambahRiwayat(riwayat: RiwayatKurir[], status: string, waktu: Date): RiwayatKurir[] {
  return riwayat.at(-1)?.status === status ? riwayat : [...riwayat, { status, waktu: waktu.toISOString() }];
}

const kolomDriver = (d: DriverKurir | null): PerubahanPengiriman =>
  d ? { driver_nama: d.nama, driver_telepon: d.telepon, driver_plat: d.plat, driver_foto: d.foto } : {};

/** Baris dengan perubahan yang baru saja disimpan (tanpa membaca ulang database). */
function gabung(row: PengirimanRow, ubah: PerubahanPengiriman, waktu: Date): PengirimanRow {
  const adaIsi = Object.keys(ubah).some((k) => k !== "disinkron_pada");
  return { ...row, ...ubah, diperbarui_pada: adaIsi ? waktu : row.diperbarui_pada } as PengirimanRow;
}

/**
 * Perubahan (hanya kolom yang berbeda) dari data order Biteship. Field yang tidak dikirim Biteship (null) tidak menghapus
 * data lama. Riwayat memakai courier.history bila ada; status baru ditambahkan dengan waktu `waktuStatus`.
 */
function perubahanDariOrder(row: PengirimanRow, o: Omit<OrderBiteship, "id">, waktuStatus: Date): PerubahanPengiriman {
  const ubah: PerubahanPengiriman = {};
  if (o.status !== row.status) ubah.status = o.status;
  const riwayat = tambahRiwayat(o.riwayat ?? row.riwayat, o.status, waktuStatus);
  if (JSON.stringify(riwayat) !== JSON.stringify(row.riwayat)) ubah.riwayat = riwayat;
  if (o.harga !== null && o.harga !== row.harga) ubah.harga = o.harga;
  if (o.nomorResi && o.nomorResi !== row.nomor_resi) ubah.nomor_resi = o.nomorResi;
  if (o.trackingId && o.trackingId !== row.tracking_id) ubah.tracking_id = o.trackingId;
  if (o.linkLacak && o.linkLacak !== row.link_lacak) ubah.link_lacak = o.linkLacak;
  if (o.driver) {
    if (o.driver.nama && o.driver.nama !== row.driver_nama) ubah.driver_nama = o.driver.nama;
    if (o.driver.telepon && o.driver.telepon !== row.driver_telepon) ubah.driver_telepon = o.driver.telepon;
    if (o.driver.plat && o.driver.plat !== row.driver_plat) ubah.driver_plat = o.driver.plat;
    if (o.driver.foto && o.driver.foto !== row.driver_foto) ubah.driver_foto = o.driver.foto;
  }
  return ubah;
}

/** Status efektif tanpa menyimpan apa pun: pengiriman simulasi dihitung majunya terhadap waktu `sekarang`. */
function statusEfektif(row: PengirimanRow, sekarang: Date): string {
  if (row.penyedia !== "simulasi") return row.status;
  return majukanSimulasi({ status: row.status, dibuatPada: row.dibuat_pada, riwayat: row.riwayat }, sekarang, detikLangkahSimulasi())?.status ?? row.status;
}

/**
 * Pengiriman dengan status terkini: simulasi dimajukan menurut waktu lalu disimpan (tetap benar setelah server restart),
 * pengiriman Biteship yang aktif dan basi (> 30 detik) disegarkan dari GET /v1/orders/:id. Gagal menyegarkan tidak
 * menggagalkan permintaan: data tersimpan tetap dikembalikan dan dicoba lagi 30 detik kemudian.
 */
async function terkini(row: PengirimanRow | null): Promise<PengirimanRow | null> {
  if (!row) return null;
  const sekarang = detikIni();

  if (row.penyedia === "simulasi") {
    const maju = majukanSimulasi({ status: row.status, dibuatPada: row.dibuat_pada, riwayat: row.riwayat }, sekarang, detikLangkahSimulasi());
    if (!maju) return row;
    const ubah: PerubahanPengiriman = { status: maju.status, riwayat: maju.riwayat, ...kolomDriver(maju.driver) };
    // Bersyarat status lama: bila permintaan lain (mis. pembatalan) baru saja mengubahnya, baca ulang saja
    const tersimpan = await PengirimanModel.perbarui(row.id, ubah, sekarang, row.status);
    return tersimpan ? gabung(row, ubah, sekarang) : PengirimanModel.byId(row.id);
  }

  const basi = !row.disinkron_pada || sekarang.getTime() - row.disinkron_pada.getTime() >= BASI_MS;
  if (!statusKurirAktif(row.status) || !row.id_eksternal || !kunciBiteship() || !basi) return row;
  try {
    const order = await ambilOrderBiteship(row.id_eksternal);
    const ubah: PerubahanPengiriman = { ...perubahanDariOrder(row, order, sekarang), disinkron_pada: sekarang };
    await PengirimanModel.perbarui(row.id, ubah, sekarang);
    return gabung(row, ubah, sekarang);
  } catch (error) {
    logger.warn({ pengirimanId: row.id, pesan: (error as Error).message }, "Gagal menyegarkan status kurir dari Biteship; data tersimpan dipakai");
    await PengirimanModel.perbarui(row.id, { disinkron_pada: sekarang }, sekarang);
    return row;
  }
}

export function keDtoPengiriman(r: PengirimanRow): PengirimanDto {
  const kurir = r.kurir as KurirKode;
  const layanan = r.layanan as LayananKurir;
  const adaDriver = Boolean(r.driver_nama || r.driver_telepon || r.driver_plat || r.driver_foto);
  return {
    id: r.id,
    kurir,
    layanan,
    namaLayanan: namaLayananKurir(kurir, layanan),
    status: r.status,
    statusLabel: labelStatusKurir(r.status),
    tahap: tahapKurir(r.status),
    aktif: statusKurirAktif(r.status),
    bisaDibatalkan: statusKurirBisaDibatalkan(r.status),
    harga: r.harga,
    nomorResi: r.nomor_resi,
    linkLacak: r.link_lacak,
    driver: adaDriver ? { nama: r.driver_nama, telepon: r.driver_telepon, plat: r.driver_plat, foto: r.driver_foto } : null,
    riwayat: r.riwayat.map((e) => ({ status: e.status, statusLabel: labelStatusKurir(e.status), waktu: e.waktu })),
    simulasi: r.penyedia === "simulasi",
    dibuatPada: r.dibuat_pada.toISOString(),
    diperbaruiPada: r.diperbarui_pada.toISOString(),
  };
}

// ---------- Untuk pedagang (/api/orders/:kode/kurir*) ----------

/** GET /api/orders/:kode/kurir */
export async function infoKurir(tokoId: number, kode: string): Promise<InfoKurir> {
  const mode = modeKurir();
  const k = await konteksAtau404(tokoId, kode);
  const p = await terkini(await PengirimanModel.terbaru(k.id));
  const alasan = alasanTidakBisaPanggil(k, p ? statusKurirAktif(p.status) : false, mode);
  return {
    mode,
    bisaPanggil: alasan === null,
    alasan,
    peringatanCod: k.metode === "COD" && !k.lunas,
    pengiriman: p ? keDtoPengiriman(p) : null,
  };
}

const PESAN_TANPA_LAYANAN = "GoSend dan GrabExpress belum tersedia untuk alamat ini. Coba lagi nanti atau antar sendiri.";

function pesanTerlaluJauh(km: number) {
  return `Alamat pembeli ±${Math.round(km)} km dari pasar, di luar jangkauan kurir (maks. ${JARAK_MAKS_SIMULASI_KM} km).`;
}

/** Memastikan kurir boleh dipanggil untuk pesanan ini; mengembalikan konteksnya. */
async function syaratPanggil(tokoId: number, kode: string, mode: ModeKurir): Promise<KonteksPesanan> {
  if (mode === "nonaktif") throw new GalatKurir(ALASAN_KURIR.nonaktif, 503);
  const k = await konteksAtau404(tokoId, kode);
  const p = await terkini(await PengirimanModel.terbaru(k.id));
  const aktif = p ? statusKurirAktif(p.status) : false;
  const alasan = alasanTidakBisaPanggil(k, aktif, mode);
  if (alasan) throw new GalatKurir(alasan, aktif && alasan === ALASAN_KURIR.masihAktif ? 409 : 400);
  return k;
}

/** GET /api/orders/:kode/kurir/tarif — pilihan GoSend/GrabExpress, termurah dulu. */
export async function tarifKurir(tokoId: number, kode: string): Promise<{ mode: ModeKurir; pilihan: TarifKurir[] }> {
  const mode = modeKurir();
  const k = await syaratPanggil(tokoId, kode, mode).catch((error: unknown) => {
    // Kontrak tarif: pesanan yang tidak bisa memanggil kurir dibalas 400 (503 tetap untuk fitur nonaktif)
    if (error instanceof GalatKurir && error.status === 409) throw new GalatKurir(error.message, 400);
    throw error;
  });
  const tujuan = { lat: k.lat!, lng: k.lng! };
  let pilihan: TarifKurir[];
  if (mode === "biteship") {
    pilihan = await tarifBiteship(titikPasar(), tujuan, itemBiteship(await PengirimanModel.itemPesanan(k.id)));
  } else {
    const km = jarakKm(titikPasar(), tujuan);
    pilihan = tarifSimulasi(km);
    if (pilihan.length === 0) throw new GalatKurir(pesanTerlaluJauh(km), 400);
  }
  if (pilihan.length === 0) throw new GalatKurir(PESAN_TANPA_LAYANAN, 400);
  return { mode, pilihan: urutkanTarif(pilihan) };
}

/** POST /api/orders/:kode/kurir — memesan kurir; satu pengiriman aktif per pesanan. */
export async function panggilKurir(tokoId: number, kode: string, kurir: KurirKode, layanan: LayananKurir): Promise<PengirimanDto> {
  const mode = modeKurir();
  const k = await syaratPanggil(tokoId, kode, mode);
  const nama = namaLayananKurir(kurir, layanan);
  const tujuan = { lat: k.lat!, lng: k.lng! };
  const pasar = infoPasar();

  let tarifSim: TarifKurir | undefined;
  if (mode === "simulasi") {
    const km = jarakKm(titikPasar(), tujuan);
    const pilihan = tarifSimulasi(km);
    if (pilihan.length === 0) throw new GalatKurir(pesanTerlaluJauh(km), 400);
    tarifSim = pilihan.find((t) => t.kurir === kurir && t.layanan === layanan);
    if (!tarifSim) throw new GalatKurir(`${nama} tidak tersedia untuk alamat ini. Pilih layanan lain.`, 400);
  }
  const items = mode === "biteship" ? itemBiteship(await PengirimanModel.itemPesanan(k.id)) : [];

  const id = await PengirimanModel.dalamKunciPesanan(k.id, async (conn, statusPesanan) => {
    // Diperiksa ulang selagi pesanan terkunci: dua klik "Panggil kurir" bersamaan hanya menghasilkan satu pemesanan
    if (statusPesanan !== "Diproses") throw new GalatKurir(alasanTidakBisaPanggil({ ...k, status: statusPesanan ?? "" }, false, mode) ?? ALASAN_KURIR.belumDiterima, 400);
    const sekarang = detikIni();
    const terakhir = await PengirimanModel.terbaru(k.id, conn);
    if (terakhir && statusKurirAktif(statusEfektif(terakhir, sekarang))) throw new GalatKurir(ALASAN_KURIR.masihAktif, 409);

    if (mode === "simulasi" && tarifSim) {
      const idBaru = await PengirimanModel.buat(conn, {
        pesananId: k.id,
        penyedia: "simulasi",
        kurir,
        layanan,
        idEksternal: null,
        nomorResi: null,
        trackingId: null,
        status: "confirmed",
        harga: tarifSim.harga,
        driver: null,
        linkLacak: null,
        riwayat: [{ status: "confirmed", waktu: sekarang.toISOString() }],
        waktu: sekarang,
      });
      await PengirimanModel.aturIdEksternal(conn, idBaru, `SIM-${idBaru}`, `SIM-${idBaru}`);
      return idBaru;
    }

    const order = await buatOrderBiteship({
      referensi: `${k.kode}-${Date.now()}`,
      asal: {
        nama: k.toko.nama.slice(0, 100),
        telepon: k.teleponJemput!,
        alamat: `${pasar.nama}, ${pasar.alamat}`.slice(0, 250),
        catatan: `Lapak ${k.toko.nama} (${k.toko.lokasi}) di dalam ${pasar.nama}. Pesanan ${k.kode}.`.slice(0, 200),
        titik: titikPasar(),
      },
      tujuan: {
        nama: k.pembeli.slice(0, 100),
        telepon: k.teleponPembeli!,
        alamat: k.alamat!,
        catatan: [k.catatan, `Pesanan ${k.kode}`].filter(Boolean).join(" · ").slice(0, 200),
        titik: tujuan,
      },
      kurir,
      layanan,
      items,
      catatanOrder: `Pesanan ${k.kode} dari ${k.toko.nama}, ${pasar.nama}`.slice(0, 200),
    });
    try {
      return await PengirimanModel.buat(conn, {
        pesananId: k.id,
        penyedia: "biteship",
        kurir,
        layanan,
        idEksternal: order.id,
        nomorResi: order.nomorResi,
        trackingId: order.trackingId,
        status: order.status,
        harga: order.harga ?? 0,
        driver: order.driver,
        linkLacak: order.linkLacak,
        riwayat: order.riwayat ?? [{ status: order.status, waktu: sekarang.toISOString() }],
        waktu: sekarang,
      });
    } catch (error) {
      // Order sudah terbuat di Biteship tetapi gagal dicatat: dibatalkan agar kurir tidak datang tanpa catatan di sistem
      logger.error({ err: error, idBiteship: order.id, kode: k.kode }, "Order Biteship terbuat tetapi gagal disimpan; mencoba membatalkannya");
      await batalkanOrderBiteship(order.id, "Gagal dicatat oleh sistem pasar").catch((e: unknown) =>
        logger.error({ idBiteship: order.id, pesan: (e as Error).message }, "Gagal membatalkan order Biteship; batalkan manual di dashboard Biteship"),
      );
      throw error;
    }
  });

  const baris = await PengirimanModel.byId(id);
  if (!baris) throw new Error(`Pengiriman ${id} tidak ditemukan setelah dibuat`);
  return keDtoPengiriman(baris);
}

/** POST /api/orders/:kode/kurir/batal — hanya selama kurir belum mengambil pesanan. */
export async function batalkanKurir(tokoId: number, kode: string, alasan: string | null): Promise<{ pengiriman: PengirimanDto; kode: string }> {
  const k = await konteksAtau404(tokoId, kode);
  const p = await terkini(await PengirimanModel.terbaru(k.id));
  if (!p || !statusKurirAktif(p.status)) throw new GalatKurir("Tidak ada kurir aktif yang bisa dibatalkan untuk pesanan ini.", 409);
  if (!statusKurirBisaDibatalkan(p.status)) throw new GalatKurir("Kurir sudah mengambil pesanan, pengiriman tidak bisa dibatalkan lagi.", 409);
  const sekarang = detikIni();

  if (p.penyedia === "biteship") {
    if (!kunciBiteship() || !p.id_eksternal) throw new GalatKurir(ALASAN_KURIR.nonaktif, 503);
    try {
      await batalkanOrderBiteship(p.id_eksternal, alasan ?? "Dibatalkan oleh penjual");
    } catch (error) {
      const ditolak = error instanceof GalatBiteship && error.statusHulu >= 400 && error.statusHulu < 500 && error.statusHulu !== 401 && error.statusHulu !== 403;
      if (!ditolak) throw error;
      // Biasanya karena kurir sudah mengambil pesanan: status disegarkan pada pembacaan berikutnya
      await PengirimanModel.perbarui(p.id, { disinkron_pada: null }, sekarang);
      throw new GalatKurir("Layanan kurir menolak pembatalan, kemungkinan kurir sudah mengambil pesanan. Muat ulang untuk melihat status terbaru.", 409);
    }
  }

  const ubah: PerubahanPengiriman = {
    status: "cancelled",
    riwayat: tambahRiwayat(p.riwayat, "cancelled", sekarang),
    alasan_batal: alasan,
    ...(p.penyedia === "biteship" ? { disinkron_pada: sekarang } : {}),
  };
  // Simulasi: bersyarat status yang baru dibaca, agar tidak membatalkan kurir yang tepat saat itu sudah mengambil pesanan
  const tersimpan = await PengirimanModel.perbarui(p.id, ubah, sekarang, p.penyedia === "simulasi" ? p.status : undefined);
  if (!tersimpan) throw new GalatKurir("Status kurir baru saja berubah. Muat ulang lalu coba lagi.", 409);
  return { pengiriman: keDtoPengiriman(gabung(p, ubah, sekarang)), kode: k.kode };
}

// ---------- Untuk pembeli ----------

/** Pengiriman terbaru pesanan milik pembeli (status ikut disegarkan), null bila belum ada. */
export async function pengirimanPembeli(pembeliId: number, kode: string): Promise<PengirimanDto | null> {
  const row = await terkini(await PengirimanModel.terbaruMilikPembeli(kode, pembeliId));
  return row ? keDtoPengiriman(row) : null;
}

// ---------- Webhook Biteship ----------

/**
 * Menerapkan event webhook (order.status, order.price, order.waybill_id) ke pengiriman dengan id_eksternal = order_id.
 * Order yang tidak dikenal dan event lain diabaikan.
 */
export async function prosesWebhookBiteship(isi: Record<string, unknown>): Promise<"diperbarui" | "diabaikan"> {
  const w = dataWebhook(isi);
  if (!w.orderId) return "diabaikan";
  const row = await PengirimanModel.byIdEksternal(w.orderId);
  if (!row || row.penyedia !== "biteship") return "diabaikan";
  const sekarang = detikIni();

  let ubah: PerubahanPengiriman = {};
  if (w.event === "order.status") {
    if (!w.status) return "diabaikan";
    // Event yang datang terlambat tidak boleh menghidupkan lagi pengiriman yang sudah selesai atau dibatalkan
    if (!statusKurirAktif(row.status) && statusKurirAktif(w.status)) return "diabaikan";
    ubah = perubahanDariOrder(row, { status: w.status, harga: null, nomorResi: w.nomorResi, trackingId: w.trackingId, linkLacak: w.linkLacak, driver: w.driver, riwayat: null }, w.waktu ?? sekarang);
  } else if (w.event === "order.price") {
    if (w.harga !== null && w.harga !== row.harga) ubah.harga = w.harga;
  } else if (w.event === "order.waybill_id") {
    if (w.nomorResi && w.nomorResi !== row.nomor_resi) ubah.nomor_resi = w.nomorResi;
    if (w.trackingId && w.trackingId !== row.tracking_id) ubah.tracking_id = w.trackingId;
  } else {
    return "diabaikan";
  }
  if (Object.keys(ubah).length === 0) return "diabaikan";
  await PengirimanModel.perbarui(row.id, { ...ubah, disinkron_pada: sekarang }, sekarang);
  return "diperbarui";
}
