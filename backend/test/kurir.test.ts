import assert from "node:assert/strict";
import { test } from "node:test";
import { bacaIsiWebhook, cekHeaderWebhook, dataWebhook, riwayatDariHistory, tarifDariBalasan } from "../src/services/biteship";
import { DRIVER_SIMULASI, jarakKm, majukanSimulasi, statusSimulasi, tarifSimulasi, URUTAN_SIMULASI } from "../src/services/kurirSimulasi";
import {
  ALASAN_KURIR,
  alasanTidakBisaPanggil,
  estimasiBiteship,
  labelStatusKurir,
  namaLayananKurir,
  statusKurirAktif,
  statusKurirBisaDibatalkan,
  tahapKurir,
  urutkanTarif,
} from "../src/services/kurirStatus";
import { teleponBiteship } from "../src/utils/telepon";
import { validateBatalKurir, validatePanggilKurir } from "../src/validators";

// Logika murni fitur kurir (tanpa database dan jaringan).

test("status Biteship dipetakan ke label, tahap, aktif, dan bisa dibatalkan", () => {
  const harapan: [status: string, label: string, tahap: string, aktif: boolean, batal: boolean][] = [
    ["confirmed", "Mencari kurir", "mencari", true, true],
    ["scheduled", "Terjadwal", "mencari", true, true],
    ["allocated", "Kurir ditemukan", "menjemput", true, true],
    ["picking_up", "Kurir menuju lapak", "menjemput", true, true],
    ["picked", "Pesanan sudah diambil kurir", "mengantar", true, false],
    ["dropping_off", "Kurir menuju pembeli", "mengantar", true, false],
    ["in_transit", "Dalam perjalanan", "mengantar", true, false],
    ["on_hold", "Tertahan", "mengantar", true, false],
    ["delivered", "Terkirim ke pembeli", "selesai", false, false],
    ["cancelled", "Dibatalkan", "gagal", false, false],
    ["courier_not_found", "Kurir tidak ditemukan", "gagal", false, false],
    ["rejected", "Ditolak kurir", "gagal", false, false],
    ["return_in_transit", "Dikembalikan ke lapak", "gagal", true, false],
    ["returned", "Sudah dikembalikan", "gagal", false, false],
    ["disposed", "Dimusnahkan", "gagal", false, false],
  ];
  for (const [status, label, tahap, aktif, batal] of harapan) {
    assert.equal(labelStatusKurir(status), label, status);
    assert.equal(tahapKurir(status), tahap, status);
    assert.equal(statusKurirAktif(status), aktif, status);
    assert.equal(statusKurirBisaDibatalkan(status), batal, status);
  }
  // Status yang belum dikenal: tetap dianggap aktif agar tidak memanggil kurir ganda
  assert.equal(labelStatusKurir("status_baru"), "Status kurir: status baru");
  assert.equal(tahapKurir("status_baru"), "gagal");
  assert.equal(statusKurirAktif("status_baru"), true);
  assert.equal(statusKurirBisaDibatalkan("status_baru"), false);
});

test("nama layanan kurir", () => {
  assert.equal(namaLayananKurir("gojek", "instant"), "GoSend Instant");
  assert.equal(namaLayananKurir("gojek", "same_day"), "GoSend Same Day");
  assert.equal(namaLayananKurir("grab", "instant"), "GrabExpress Instant");
  assert.equal(namaLayananKurir("grab", "same_day"), "GrabExpress Same Day");
  assert.equal(namaLayananKurir("grab", "instant_car"), "GrabExpress Instant Car");
});

test("status simulasi maju satu langkah tiap N detik sejak dibuat", () => {
  const dibuat = new Date("2026-12-02T03:00:00.000Z");
  const pada = (detik: number) => new Date(dibuat.getTime() + detik * 1000);

  assert.equal(statusSimulasi(dibuat, pada(0), 15).status, "confirmed");
  assert.equal(statusSimulasi(dibuat, pada(14.9), 15).status, "confirmed");
  assert.equal(statusSimulasi(dibuat, pada(15), 15).status, "allocated");
  assert.equal(statusSimulasi(dibuat, pada(30), 15).status, "picking_up");
  assert.equal(statusSimulasi(dibuat, pada(45), 15).status, "picked");
  assert.equal(statusSimulasi(dibuat, pada(60), 15).status, "dropping_off");
  assert.equal(statusSimulasi(dibuat, pada(75), 15).status, "delivered");
  assert.equal(statusSimulasi(dibuat, pada(10_000), 15).status, "delivered");
  // Jam mundur (mis. beda jam server) tidak membuat status mundur di bawah awal
  assert.equal(statusSimulasi(dibuat, pada(-30), 15).status, "confirmed");

  const lengkap = statusSimulasi(dibuat, pada(10_000), 15);
  assert.deepEqual(lengkap.riwayat.map((r) => r.status), [...URUTAN_SIMULASI]);
  assert.equal(lengkap.riwayat[2].waktu, "2026-12-02T03:00:30.000Z", "waktu riwayat = jadwal langkah, bukan saat dibaca");
});

test("majukanSimulasi menambah riwayat yang terlewat dan driver sejak allocated", () => {
  const dibuat = new Date("2026-12-02T03:00:00.000Z");
  const awal = { status: "confirmed", dibuatPada: dibuat, riwayat: [{ status: "confirmed", waktu: dibuat.toISOString() }] };

  assert.equal(majukanSimulasi(awal, new Date(dibuat.getTime() + 10_000), 15), null, "belum waktunya maju");

  const maju = majukanSimulasi(awal, new Date(dibuat.getTime() + 31_000), 15);
  assert.ok(maju);
  assert.equal(maju.status, "picking_up");
  assert.deepEqual(maju.riwayat, [
    { status: "confirmed", waktu: "2026-12-02T03:00:00.000Z" },
    { status: "allocated", waktu: "2026-12-02T03:00:15.000Z" },
    { status: "picking_up", waktu: "2026-12-02T03:00:30.000Z" },
  ]);
  assert.deepEqual(maju.driver, DRIVER_SIMULASI);
  assert.deepEqual(DRIVER_SIMULASI, { nama: "Budi Santoso (simulasi)", telepon: "081200000000", plat: "N 1234 SIM", foto: null });

  // Sudah dibatalkan atau sudah terkirim: tidak maju lagi
  assert.equal(majukanSimulasi({ ...awal, status: "cancelled" }, new Date(dibuat.getTime() + 999_000), 15), null);
  assert.equal(majukanSimulasi({ ...awal, status: "delivered" }, new Date(dibuat.getTime() + 999_000), 15), null);
});

test("tarif simulasi dari jarak: tetap, dibulatkan ke atas ke Rp500, termurah dulu", () => {
  const dekat = tarifSimulasi(1.2);
  const harga = Object.fromEntries(dekat.map((t) => [`${t.kurir}/${t.layanan}`, t.harga]));
  assert.deepEqual(harga, {
    "gojek/instant": 13_000, // 10.000 + 2.500 x 1,2 = 13.000
    "grab/instant": 13_000, // 9.500 + 2.600 x 1,2 = 12.620 -> 13.000
    "gojek/same_day": 10_000, // 8.000 + 1.500 x 1,2 = 9.800 -> 10.000
    "grab/same_day": 9_500, // 7.500 + 1.600 x 1,2 = 9.420 -> 9.500
    "grab/instant_car": 30_500, // 25.000 + 4.500 x 1,2 = 30.400 -> 30.500
  });
  for (const t of dekat) assert.equal(t.harga % 500, 0);
  assert.deepEqual(tarifSimulasi(1.2), dekat, "deterministik");

  const nama = Object.fromEntries(dekat.map((t) => [`${t.kurir}/${t.layanan}`, `${t.namaLayanan} · ${t.estimasi}`]));
  assert.equal(nama["gojek/instant"], "GoSend Instant · ± 20 menit");
  assert.equal(nama["grab/instant_car"], "GrabExpress Instant Car · ± 25 menit");
  assert.equal(nama["grab/same_day"], "GrabExpress Same Day · 6–8 jam");

  assert.deepEqual(urutkanTarif(dekat).map((t) => `${t.kurir}/${t.layanan}`), ["grab/same_day", "gojek/same_day", "gojek/instant", "grab/instant", "grab/instant_car"]);
  assert.deepEqual(tarifSimulasi(40.5), [], "di luar jangkauan 40 km");
  assert.equal(tarifSimulasi(0).find((t) => t.kurir === "gojek" && t.layanan === "instant")?.harga, 10_000);
});

test("jarak haversine", () => {
  const pasar = { lat: -7.9687463, lng: 112.6282917 };
  assert.equal(jarakKm(pasar, pasar), 0);
  // 0,01 derajat lintang ≈ 1,112 km
  assert.ok(Math.abs(jarakKm(pasar, { lat: pasar.lat + 0.01, lng: pasar.lng }) - 1.112) < 0.01);
});

test("nomor telepon untuk Biteship: angka saja dengan awalan 0", () => {
  assert.equal(teleponBiteship("+62 812-3456-7890"), "081234567890");
  assert.equal(teleponBiteship("62812 3456 7890"), "081234567890");
  assert.equal(teleponBiteship("0812 3456 7890"), "081234567890");
  assert.equal(teleponBiteship("+62 (0)812.3456.7890"), "081234567890");
  assert.equal(teleponBiteship("81234567890"), "081234567890");
  assert.equal(teleponBiteship("(0341) 123456"), "0341123456");
  assert.equal(teleponBiteship(""), null);
  assert.equal(teleponBiteship(null), null);
  assert.equal(teleponBiteship(undefined), null);
  assert.equal(teleponBiteship("12345"), null);
  assert.equal(teleponBiteship("0812abc"), null);
  assert.equal(teleponBiteship("+1 202 555 0100"), null);
});

test("header rahasia webhook Biteship", () => {
  const rahasia = "rahasia-uji-yang-panjang";
  assert.equal(cekHeaderWebhook({ "x-pasar-webhook": rahasia }, "X-Pasar-Webhook", rahasia, true), "valid", "nama header tidak peka huruf besar-kecil");
  assert.equal(cekHeaderWebhook({ "x-pasar-webhook": "salah" }, "X-Pasar-Webhook", rahasia, false), "ditolak");
  assert.equal(cekHeaderWebhook({ "x-pasar-webhook": `${rahasia}x` }, "X-Pasar-Webhook", rahasia, false), "ditolak");
  assert.equal(cekHeaderWebhook({}, "X-Pasar-Webhook", rahasia, false), "ditolak");
  assert.equal(cekHeaderWebhook({ "x-pasar-webhook": "" }, "X-Pasar-Webhook", rahasia, false), "ditolak");
  // Belum diatur: diterima di development, ditolak (503) di production
  assert.equal(cekHeaderWebhook({}, null, null, false), "tanpa_rahasia");
  assert.equal(cekHeaderWebhook({}, null, null, true), "belum_diatur");
  assert.equal(cekHeaderWebhook({}, "X-Pasar-Webhook", null, true), "belum_diatur");
});

test("isi webhook: kosong berarti ping pendaftaran", () => {
  assert.equal(bacaIsiWebhook(Buffer.alloc(0)), null);
  assert.equal(bacaIsiWebhook(Buffer.from("  \n")), null);
  assert.equal(bacaIsiWebhook({}), null);
  assert.equal(bacaIsiWebhook(undefined), null);
  assert.equal(bacaIsiWebhook(Buffer.from("{}")), null);
  assert.equal(bacaIsiWebhook(Buffer.from("bukan json")), "tidak_valid");
  assert.equal(bacaIsiWebhook(Buffer.from("[1,2]")), "tidak_valid");
  assert.deepEqual(bacaIsiWebhook(Buffer.from('{"event":"order.status","order_id":"abc"}')), { event: "order.status", order_id: "abc" });

  const w = dataWebhook({
    event: "order.status",
    order_id: "5dd599ebdefcd4158eb8470b",
    status: "allocated",
    courier_driver_name: "Andi",
    courier_driver_phone: "081299998888",
    courier_driver_plate_number: "N 1 AB",
    courier_link: "https://track.example/x",
    courier_waybill_id: "GK-11-1",
    updated_at: "2026-12-02T03:00:00Z",
  });
  assert.equal(w.status, "allocated");
  assert.deepEqual(w.driver, { nama: "Andi", telepon: "081299998888", plat: "N 1 AB", foto: null });
  assert.equal(w.nomorResi, "GK-11-1");
  assert.equal(w.waktu?.toISOString(), "2026-12-02T03:00:00.000Z");
  assert.equal(dataWebhook({ event: "order.status", order_id: "x", status: "DROP TABLE" }).status, null, "status aneh ditolak");
});

test("tarif dari balasan Biteship: hanya GoSend/GrabExpress instant, same_day, instant_car", () => {
  const pilihan = tarifDariBalasan([
    { courier_code: "gojek", courier_service_code: "instant", price: 21000, shipment_duration_range: "1 - 3", shipment_duration_unit: "hours" },
    { courier_code: "grab", courier_service_code: "same_day", price: 15000, duration: "6 - 8 Hours" },
    { courier_code: "grab", courier_service_code: "instant_car", price: 45000, shipment_duration_range: "30 - 60", shipment_duration_unit: "minutes" },
    { courier_code: "jne", courier_service_code: "reg", price: 9000 },
    { courier_code: "gojek", courier_service_code: "instant", price: 99999 },
    { courier_code: "grab", courier_service_code: "instant", price: "gratis" },
    null,
  ]);
  assert.deepEqual(pilihan, [
    { kurir: "gojek", layanan: "instant", namaLayanan: "GoSend Instant", harga: 21000, estimasi: "1–3 jam" },
    { kurir: "grab", layanan: "same_day", namaLayanan: "GrabExpress Same Day", harga: 15000, estimasi: "6–8 jam" },
    { kurir: "grab", layanan: "instant_car", namaLayanan: "GrabExpress Instant Car", harga: 45000, estimasi: "30–60 menit" },
  ]);
  assert.deepEqual(tarifDariBalasan(undefined), []);
  assert.equal(estimasiBiteship(undefined, undefined, undefined), "-");
});

test("riwayat dari courier.history Biteship: urut waktu, status berurutan sama digabung", () => {
  assert.deepEqual(
    riwayatDariHistory([
      { status: "allocated", updated_at: "2026-12-02T03:01:00Z" },
      { status: "confirmed", updated_at: "2026-12-02T03:00:00Z" },
      { status: "allocated", updated_at: "2026-12-02T03:02:00Z" },
      { status: "bukan status!", updated_at: "2026-12-02T03:03:00Z" },
    ]),
    [
      { status: "confirmed", waktu: "2026-12-02T03:00:00.000Z" },
      { status: "allocated", waktu: "2026-12-02T03:01:00.000Z" },
    ],
  );
  assert.equal(riwayatDariHistory(undefined), null);
  assert.equal(riwayatDariHistory([]), null);
});

test("syarat memanggil kurir", () => {
  const siap = { status: "Diproses", belumDibayar: false, alamat: "Jl. Ijen 1", lat: -7.97, lng: 112.62, teleponPembeli: "081234567890", teleponJemput: "081200001111" };
  assert.equal(alasanTidakBisaPanggil(siap, false, "simulasi"), null);
  assert.equal(alasanTidakBisaPanggil(siap, false, "biteship"), null);
  assert.equal(alasanTidakBisaPanggil(siap, false, "nonaktif"), ALASAN_KURIR.nonaktif);
  assert.equal(alasanTidakBisaPanggil({ ...siap, status: "Baru" }, false, "simulasi"), "Terima pesanan dulu sebelum memanggil kurir.");
  assert.equal(alasanTidakBisaPanggil({ ...siap, alamat: null }, false, "simulasi"), "Pesanan ini diambil di lapak.");
  assert.equal(alasanTidakBisaPanggil(siap, true, "simulasi"), "Masih ada kurir yang aktif untuk pesanan ini.");
  assert.equal(alasanTidakBisaPanggil({ ...siap, lat: null }, false, "simulasi"), "Alamat pembeli belum punya titik peta.");
  assert.equal(alasanTidakBisaPanggil({ ...siap, teleponPembeli: null }, false, "simulasi"), "Nomor telepon pembeli belum ada.");
  assert.equal(alasanTidakBisaPanggil({ ...siap, teleponJemput: null }, false, "simulasi"), "Lengkapi nomor telepon toko di profil toko.");
});

test("kurir tidak bisa dipanggil untuk pesanan non-COD yang belum dibayar", () => {
  const siap = { status: "Diproses", belumDibayar: false, alamat: "Jl. Ijen 1", lat: -7.97, lng: 112.62, teleponPembeli: "081234567890", teleponJemput: "081200001111" };
  const belum = { ...siap, belumDibayar: true };
  assert.equal(ALASAN_KURIR.belumDibayar, "Pembeli belum menyelesaikan pembayaran.");
  // Pesanan lama yang sempat diterima sebelum aturan lunas berlaku juga ditolak
  assert.equal(alasanTidakBisaPanggil(belum, false, "simulasi"), ALASAN_KURIR.belumDibayar);
  assert.equal(alasanTidakBisaPanggil(belum, false, "biteship"), ALASAN_KURIR.belumDibayar);
  // Pesanan Baru yang belum dibayar: alasan pembayaran lebih jelas daripada "terima pesanan dulu"
  assert.equal(alasanTidakBisaPanggil({ ...belum, status: "Baru" }, false, "simulasi"), ALASAN_KURIR.belumDibayar);
  // Fitur nonaktif, pesanan selesai, dan pesanan dibatalkan tetap didahulukan
  assert.equal(alasanTidakBisaPanggil(belum, false, "nonaktif"), ALASAN_KURIR.nonaktif);
  assert.equal(alasanTidakBisaPanggil({ ...belum, status: "Selesai" }, false, "simulasi"), ALASAN_KURIR.sudahSelesai);
  assert.equal(alasanTidakBisaPanggil({ ...belum, status: "Dibatalkan" }, false, "simulasi"), ALASAN_KURIR.sudahDibatalkan);
});

test("validasi panggil dan batal kurir", () => {
  assert.deepEqual(validatePanggilKurir({ kurir: "grab", layanan: "instant_car" }), { ok: true, data: { kurir: "grab", layanan: "instant_car" } });
  assert.equal(validatePanggilKurir({ kurir: "jne", layanan: "instant" }).ok, false);
  assert.equal(validatePanggilKurir({ kurir: "gojek", layanan: "reg" }).ok, false);
  assert.equal(validatePanggilKurir(undefined).ok, false);

  assert.deepEqual(validateBatalKurir({}), { ok: true, data: { alasan: null } });
  assert.deepEqual(validateBatalKurir({ alasan: "  Pembeli   minta batal " }), { ok: true, data: { alasan: "Pembeli minta batal" } });
  assert.equal(validateBatalKurir({ alasan: "x".repeat(201) }).ok, false);
  assert.equal(validateBatalKurir({ alasan: "<script>" }).ok, false);
  assert.equal(validateBatalKurir({ alasan: 123 }).ok, false);
});
