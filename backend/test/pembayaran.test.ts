import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { inspect } from "node:util";
import { after, afterEach, test } from "node:test";
import { batasBayarMenit } from "../src/config";
import {
  batalkanSesiSnap,
  batalkanTransaksi,
  buatTransaksiSnap,
  cocokSignature,
  cocokTandaHalamanSelesai,
  GalatMidtrans,
  idPercobaanBaru,
  kedaluwarsakanTransaksi,
  kodeDariIdPercobaan,
  konfigurasiMidtrans,
  metodeMidtrans,
  orderIdMilikPesanan,
  parseWaktuMidtrans,
  petakanStatusMidtrans,
  statusTransaksi,
  susunItemMidtrans,
  tandaHalamanSelesai,
  tokenDariRedirectUrl,
  waktuDariIdPercobaan,
  waktuMidtrans,
} from "../src/services/midtrans";
import {
  akhirSesiSnap,
  alamatHalamanSelesai,
  awalSesiSnap,
  basisPublikDari,
  batasLewat,
  bisaDibatalkanPembeli,
  bisaDibayarOnline,
  bisaDiprosesToko,
  durasiSnapMenit,
  GalatPembayaran,
  halamanSelesaiHtml,
  halamanUmumHtml,
  isiPermintaanSnap,
  keDtoPembayaranPembeli,
  keDtoPembayaranToko,
  pelangganMidtrans,
  perluCekUlangTanpaBatas,
  PESAN_BAYAR,
  sesiBisaDipakaiUlang,
  SISA_MIN_SESI_MS,
  sudahDibayar,
  transisiPembayaran,
  type DataPembayaran,
  type KeputusanTransisi,
  type MasukanSnap,
  type MasukanTransisi,
} from "../src/services/pembayaranStatus";
import { validatePesananBaru } from "../src/validators";

// Logika murni pembayaran Midtrans (tanpa database). Panggilan HTTP diuji dengan fetch tiruan, tanpa jaringan.

const KUNCI = "SB-Mid-server-UJI-rahasia-123";
const ENV_MIDTRANS = ["MIDTRANS_SERVER_KEY", "MIDTRANS_IS_PRODUCTION", "MIDTRANS_SIGNATURE_KEY", "MIDTRANS_NOTIFICATION_URL", "MIDTRANS_BATAS_BAYAR_MENIT"] as const;
const envAwal = Object.fromEntries(ENV_MIDTRANS.map((k) => [k, process.env[k]]));
const fetchAwal = globalThis.fetch;

function aturEnv(nilai: Partial<Record<(typeof ENV_MIDTRANS)[number], string>>) {
  for (const k of ENV_MIDTRANS) {
    if (nilai[k] === undefined) delete process.env[k];
    else process.env[k] = nilai[k];
  }
}

afterEach(() => {
  globalThis.fetch = fetchAwal;
});
after(() => {
  for (const k of ENV_MIDTRANS) {
    if (envAwal[k] === undefined) delete process.env[k];
    else process.env[k] = envAwal[k];
  }
});

test("status Midtrans dipetakan ke status sistem (tidak peka huruf besar-kecil)", () => {
  const harapan: [status: string, fraud: string | undefined, hasil: string][] = [
    ["settlement", undefined, "berhasil"],
    ["SETTLEMENT", undefined, "berhasil"],
    ["capture", "accept", "berhasil"],
    ["capture", "ACCEPT", "berhasil"],
    ["capture", undefined, "berhasil"],
    ["capture", "", "berhasil"],
    ["capture", "challenge", "menunggu"],
    ["capture", "deny", "gagal"],
    ["pending", undefined, "menunggu"],
    ["Pending", undefined, "menunggu"],
    ["authorize", undefined, "menunggu"],
    ["deny", undefined, "gagal"],
    ["cancel", undefined, "gagal"],
    ["failure", undefined, "gagal"],
    ["expire", undefined, "kedaluwarsa"],
    ["Expire", undefined, "kedaluwarsa"],
    ["refund", undefined, "dikembalikan"],
    ["partial_refund", undefined, "dikembalikan"],
    ["chargeback", undefined, "dikembalikan"],
    ["partial_chargeback", undefined, "dikembalikan"],
    ["status_baru", undefined, "menunggu"],
  ];
  for (const [status, fraud, hasil] of harapan) assert.equal(petakanStatusMidtrans(status, fraud), hasil, `${status}/${fraud}`);
  assert.equal(petakanStatusMidtrans(undefined, undefined), "menunggu");
  assert.equal(petakanStatusMidtrans(null, null), "menunggu");
});

test("enabled_payments Snap per metode; GoPay Auto-deduct sama dengan GoPay", () => {
  assert.deepEqual(metodeMidtrans("QRIS"), ["other_qris"]);
  assert.deepEqual(metodeMidtrans("GoPay"), ["gopay"]);
  assert.deepEqual(metodeMidtrans("GoPay Auto-deduct"), ["gopay"]);
  assert.deepEqual(metodeMidtrans("BCA VA"), ["bca_va"]);
  assert.deepEqual(metodeMidtrans("Mandiri VA"), ["echannel"]);
  assert.deepEqual(metodeMidtrans("BRI VA"), ["bri_va"]);
  assert.equal(metodeMidtrans("COD"), undefined);
  assert.equal(metodeMidtrans("OVO"), undefined);
  assert.equal(metodeMidtrans("constructor"), undefined);
  // Larik baru setiap kali: mengubah hasilnya tidak mengubah peta
  metodeMidtrans("QRIS")!.push("gopay");
  assert.deepEqual(metodeMidtrans("QRIS"), ["other_qris"]);
});

test("order_id per percobaan bayar: unik, maks. 50 karakter, dan kode pesanan bisa dibaca kembali", () => {
  const waktu = new Date("2026-12-03T04:05:06.789Z");
  const id = idPercobaanBaru("ORD-1001", waktu);
  assert.equal(id, `ORD-1001-${waktu.getTime().toString(36)}`);
  assert.match(id, /^ORD-1001-[0-9a-z]{8}$/);
  assert.equal(idPercobaanBaru("ORD-1001", waktu.getTime()), id);
  assert.notEqual(idPercobaanBaru("ORD-1001", waktu.getTime() + 1), id);
  assert.ok(idPercobaanBaru("A".repeat(20), new Date("2100-01-01T00:00:00Z")).length <= 50);
  assert.throws(() => idPercobaanBaru("A".repeat(45), waktu));

  assert.equal(kodeDariIdPercobaan(id), "ORD-1001");
  assert.equal(kodeDariIdPercobaan(idPercobaanBaru("ORD-123456", Date.now())), "ORD-123456");
  // Sesi lama memakai kode pesanan langsung sebagai order_id
  assert.equal(kodeDariIdPercobaan("ORD-1001"), "ORD-1001");
  assert.equal(kodeDariIdPercobaan("ORD-1234567"), "ORD-1234567");
  assert.equal(kodeDariIdPercobaan("payment_notif_test_G123"), "payment_notif_test_G123");
});

test("order_id: waktu percobaan dibaca kembali, dan hanya order_id milik pesanan itu yang diterima", () => {
  const waktu = new Date("2026-12-03T04:05:06.789Z");
  const id = idPercobaanBaru("ORD-1001", waktu);
  assert.equal(waktuDariIdPercobaan(id, waktu.getTime()), waktu.getTime());
  // Sesi lama (order_id = kode pesanan) dan akhiran yang bukan waktu masuk akal: tidak diketahui
  assert.equal(waktuDariIdPercobaan("ORD-1001"), null);
  assert.equal(waktuDariIdPercobaan("ORD-1001-00000001"), null);
  assert.equal(waktuDariIdPercobaan(idPercobaanBaru("ORD-1001", Date.UTC(2100, 0, 1)), waktu.getTime()), null);

  // Percobaan terkini, sesi lama ber-order_id kode pesanan, dan percobaan lama berawalan kode pesanan: milik pesanan ini
  assert.equal(orderIdMilikPesanan(id, "ORD-1001", id), true);
  assert.equal(orderIdMilikPesanan("ORD-1001", "ORD-1001", id), true);
  assert.equal(orderIdMilikPesanan(idPercobaanBaru("ORD-1001", waktu.getTime() - 60_000), "ORD-1001", id), true);
  assert.equal(orderIdMilikPesanan("ORD-1001-lama", "ORD-1001", "ORD-1001-lama"), true);
  // Milik pesanan lain (termasuk kode yang hanya berawalan sama)
  assert.equal(orderIdMilikPesanan(idPercobaanBaru("ORD-1002", waktu), "ORD-1001", id), false);
  assert.equal(orderIdMilikPesanan(idPercobaanBaru("ORD-10011", waktu), "ORD-1001", id), false);
  assert.equal(orderIdMilikPesanan("ORD-1002", "ORD-1001", null), false);
  assert.equal(orderIdMilikPesanan("ORD-1001-x", "ORD-1001", null), false);
});

test("token Snap dibaca dari redirect_url", () => {
  assert.equal(tokenDariRedirectUrl("https://app.sandbox.midtrans.com/snap/v4/redirection/66e4fa55-fdac-4ef9-91b5-733b97d1b862"), "66e4fa55-fdac-4ef9-91b5-733b97d1b862");
  assert.equal(tokenDariRedirectUrl("https://app.midtrans.com/snap/v4/redirection/abcdef12-3456/"), "abcdef12-3456");
  assert.equal(tokenDariRedirectUrl("https://contoh.id/bayar"), null);
  assert.equal(tokenDariRedirectUrl(null), null);
});

test("item_details Snap: id produk, nama maks. 50, baris ongkir, dan cadangan satu baris bila jumlah tidak sama", () => {
  const items = [
    { produkId: 7, nama: "Rawon daging", harga: 30000, qty: 2 },
    { produkId: null, nama: "Es teh manis ".repeat(6), harga: 5000, qty: 1 },
  ];
  const hasil = susunItemMidtrans(items, 8000, 73000, "ORD-1001");
  assert.deepEqual(hasil, [
    { id: "P7", name: "Rawon daging", price: 30000, quantity: 2 },
    { id: "ITEM-2", name: "Es teh manis ".repeat(6).trim().slice(0, 50), price: 5000, quantity: 1 },
    { id: "ONGKIR", name: "Ongkos kirim", price: 8000, quantity: 1 },
  ]);
  assert.ok(hasil.every((b) => b.name.length <= 50));
  assert.equal(hasil.reduce((s, b) => s + b.price * b.quantity, 0), 73000);

  // Tanpa ongkir: tidak ada baris ONGKIR
  assert.deepEqual(susunItemMidtrans([{ produkId: 1, nama: "Soto", harga: 25000, qty: 1 }], 0, 25000, "ORD-1"), [{ id: "P1", name: "Soto", price: 25000, quantity: 1 }]);
  // Jumlah tidak sama dengan tagihan: satu baris PESANAN agar Midtrans tidak menolak
  assert.deepEqual(susunItemMidtrans(items, 8000, 80000, "ORD-1001"), [{ id: "PESANAN", name: "Pesanan ORD-1001", price: 80000, quantity: 1 }]);
  // Angka tidak wajar (harga 0 atau pecahan) dan daftar kosong juga memakai cadangan
  assert.deepEqual(susunItemMidtrans([{ produkId: 1, nama: "Gratis", harga: 0, qty: 1 }], 8000, 8000, "ORD-2"), [{ id: "PESANAN", name: "Pesanan ORD-2", price: 8000, quantity: 1 }]);
  assert.deepEqual(susunItemMidtrans([], 0, 5000, "ORD-3"), [{ id: "PESANAN", name: "Pesanan ORD-3", price: 5000, quantity: 1 }]);
});

test("waktu Midtrans memakai WIB (+0700)", () => {
  assert.equal(waktuMidtrans(new Date("2026-12-02T17:30:05Z")), "2026-12-03 00:30:05 +0700");
  assert.equal(waktuMidtrans(new Date("2026-01-01T00:00:00Z")), "2026-01-01 07:00:00 +0700");

  assert.equal(parseWaktuMidtrans("2026-12-03 00:30:05")?.toISOString(), "2026-12-02T17:30:05.000Z");
  assert.equal(parseWaktuMidtrans(" 2026-01-01 07:00:00 ")?.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(parseWaktuMidtrans("2026-02-31 10:00:00"), null);
  assert.equal(parseWaktuMidtrans("2026-12-03T00:30:05Z"), null);
  assert.equal(parseWaktuMidtrans(""), null);
  assert.equal(parseWaktuMidtrans(undefined), null);
  assert.equal(parseWaktuMidtrans(12345), null);
});

const sha512 = (teks: string) => createHash("sha512").update(teks).digest("hex");

test("signature notifikasi: server key, kunci signature tambahan, dan penolakan", () => {
  const isi = ["ORD-1001-mj4k2x1a", "200", "58000.00"] as const;
  aturEnv({ MIDTRANS_SERVER_KEY: KUNCI });
  const denganServerKey = sha512(isi.join("") + KUNCI);
  assert.equal(cocokSignature(...isi, denganServerKey), true);
  assert.equal(cocokSignature(...isi, denganServerKey.toUpperCase()), true);
  assert.equal(cocokSignature("ORD-1001-mj4k2x1b", "200", "58000.00", denganServerKey), false);
  assert.equal(cocokSignature(...isi, sha512(isi.join("") + "kunci-lain")), false);
  assert.equal(cocokSignature(...isi, "bukan-hex"), false);
  assert.equal(cocokSignature(...isi, ""), false);

  // Kunci signature tambahan: keduanya diterima
  aturEnv({ MIDTRANS_SERVER_KEY: KUNCI, MIDTRANS_SIGNATURE_KEY: "kunci-signature" });
  assert.equal(cocokSignature(...isi, sha512(isi.join("") + "kunci-signature")), true);
  assert.equal(cocokSignature(...isi, denganServerKey), true);

  // Tanpa kunci apa pun: selalu ditolak
  aturEnv({});
  assert.equal(cocokSignature(...isi, denganServerKey), false);
});

test("tanda alamat halaman selesai: HMAC server key, 32 karakter base64url, round trip dan penolakan", () => {
  aturEnv({ MIDTRANS_SERVER_KEY: KUNCI });
  const orderId = "ORD-1001-mj4k2x1a";
  const tanda = tandaHalamanSelesai(orderId);
  assert.match(tanda, /^[A-Za-z0-9_-]{32}$/);
  assert.equal(tanda, createHmac("sha256", KUNCI).update(`finish:${orderId}`).digest("base64url").slice(0, 32));
  assert.equal(tandaHalamanSelesai(orderId), tanda);
  assert.notEqual(tandaHalamanSelesai("ORD-1002-mj4k2x1a"), tanda);
  assert.equal(cocokTandaHalamanSelesai(orderId, tanda), true);

  // Satu karakter diganti, tanda pesanan lain, panjang salah, kosong, atau 32 byte yang bukan 32 karakter: ditolak
  assert.equal(cocokTandaHalamanSelesai(orderId, (tanda[0] === "A" ? "B" : "A") + tanda.slice(1)), false);
  assert.equal(cocokTandaHalamanSelesai("ORD-1002-mj4k2x1a", tanda), false);
  assert.equal(cocokTandaHalamanSelesai(orderId, tanda.slice(0, 31)), false);
  assert.equal(cocokTandaHalamanSelesai(orderId, `${tanda}A`), false);
  assert.equal(cocokTandaHalamanSelesai(orderId, ""), false);
  assert.equal(cocokTandaHalamanSelesai(orderId, "é".repeat(16)), false);

  // Server key diganti: tanda lama tidak berlaku lagi; tanpa server key tidak ada tanda yang cocok
  aturEnv({ MIDTRANS_SERVER_KEY: "SB-Mid-server-LAIN" });
  assert.equal(cocokTandaHalamanSelesai(orderId, tanda), false);
  aturEnv({});
  assert.equal(cocokTandaHalamanSelesai(orderId, tanda), false);
  assert.throws(() => tandaHalamanSelesai(orderId), (e: unknown) => e instanceof GalatMidtrans && e.jenis === "belum_diatur");
});

test("konfigurasi Midtrans dari env", () => {
  aturEnv({});
  assert.equal(konfigurasiMidtrans(), null);

  aturEnv({ MIDTRANS_SERVER_KEY: ` "${KUNCI}" `, MIDTRANS_IS_PRODUCTION: "false" });
  assert.deepEqual(konfigurasiMidtrans(), {
    serverKey: KUNCI,
    isProduction: false,
    snapBase: "https://app.sandbox.midtrans.com/snap/v1",
    coreBase: "https://api.sandbox.midtrans.com",
  });

  aturEnv({ MIDTRANS_SERVER_KEY: "Mid-server-produksi", MIDTRANS_IS_PRODUCTION: "TRUE", MIDTRANS_NOTIFICATION_URL: "https://tunnel.contoh.id/api/public/payments/midtrans/notification" });
  assert.deepEqual(konfigurasiMidtrans(), {
    serverKey: "Mid-server-produksi",
    isProduction: true,
    snapBase: "https://app.midtrans.com/snap/v1",
    coreBase: "https://api.midtrans.com",
    notificationUrl: "https://tunnel.contoh.id/api/public/payments/midtrans/notification",
  });

  aturEnv({ MIDTRANS_SERVER_KEY: KUNCI, MIDTRANS_NOTIFICATION_URL: "bukan url" });
  assert.equal(konfigurasiMidtrans()?.notificationUrl, undefined);
});

test("batas bayar menit: bawaan 60, dijepit 5-1440", () => {
  aturEnv({});
  assert.equal(batasBayarMenit(), 60);
  aturEnv({ MIDTRANS_BATAS_BAYAR_MENIT: "30" });
  assert.equal(batasBayarMenit(), 30);
  aturEnv({ MIDTRANS_BATAS_BAYAR_MENIT: "1" });
  assert.equal(batasBayarMenit(), 5);
  aturEnv({ MIDTRANS_BATAS_BAYAR_MENIT: "99999" });
  assert.equal(batasBayarMenit(), 1440);
  aturEnv({ MIDTRANS_BATAS_BAYAR_MENIT: "satu jam" });
  assert.equal(batasBayarMenit(), 60);
});

test("pesanan baru: GoPay Auto-deduct diterima dan disimpan sebagai GoPay", () => {
  const dasar = { items: [{ produkId: 1, qty: 2 }], alamat: "Jl. Ijen 1, Malang" };
  const lama = validatePesananBaru({ ...dasar, metode: "GoPay Auto-deduct" });
  assert.equal(lama.ok && lama.data.metode, "GoPay");
  for (const metode of ["QRIS", "GoPay", "BCA VA", "Mandiri VA", "BRI VA", "COD"]) {
    const v = validatePesananBaru({ ...dasar, metode });
    assert.equal(v.ok && v.data.metode, metode);
  }
  assert.equal(validatePesananBaru({ ...dasar, metode: "OVO" }).ok, false);
  assert.equal(validatePesananBaru({ ...dasar }).ok, false);
});

// ---------- Transisi status ----------

const BATAS = new Date("2026-12-03T05:00:00Z");
const SEBELUM_BATAS = new Date("2026-12-03T04:30:00Z");
const SETELAH_BATAS = new Date("2026-12-03T05:00:30Z");

const masukan = (m: Partial<MasukanTransisi>): MasukanTransisi => ({
  status: "menunggu",
  hasil: "menunggu",
  percobaanTerkini: true,
  jumlahCocok: true,
  statusPesanan: "Baru",
  kedaluwarsaPada: BATAS,
  sekarang: SEBELUM_BATAS,
  ...m,
});

const keputusan = (k: Partial<KeputusanTransisi> & Pick<KeputusanTransisi, "status">): KeputusanTransisi => ({
  lunas: false,
  perluRefund: false,
  batalkanPesanan: false,
  simpanDetail: false,
  audit: null,
  ...k,
});

test("transisi: lunas hanya bila jumlah sama; pesanan yang sudah dibatalkan ditandai perlu refund", () => {
  assert.deepEqual(transisiPembayaran(masukan({ hasil: "berhasil" })), keputusan({ status: "berhasil", lunas: true, simpanDetail: true, audit: "pembayaran_berhasil" }));
  assert.deepEqual(transisiPembayaran(masukan({ status: "gagal", hasil: "berhasil" })), keputusan({ status: "berhasil", lunas: true, simpanDetail: true, audit: "pembayaran_berhasil" }));
  assert.deepEqual(transisiPembayaran(masukan({ hasil: "berhasil", jumlahCocok: false })), keputusan({ status: "menunggu", audit: "pembayaran_jumlah_tidak_cocok" }));
  // Uang masuk setelah dibatalkan (kedaluwarsa atau ditolak): lunas, tetap Dibatalkan, perlu refund
  for (const status of ["kedaluwarsa", "gagal", "menunggu"] as const) {
    assert.deepEqual(
      transisiPembayaran(masukan({ status, hasil: "berhasil", statusPesanan: "Dibatalkan" })),
      keputusan({ status: "berhasil", lunas: true, perluRefund: true, simpanDetail: true, audit: "pembayaran_setelah_batal" }),
      status,
    );
  }
  // Percobaan lama yang ternyata dibayar tetap diterapkan
  assert.deepEqual(transisiPembayaran(masukan({ hasil: "berhasil", percobaanTerkini: false })), keputusan({ status: "berhasil", lunas: true, simpanDetail: true, audit: "pembayaran_berhasil" }));
});

test("transisi: berhasil tidak pernah diturunkan; pending setelah lunas hanya bacaan lama", () => {
  assert.deepEqual(transisiPembayaran(masukan({ status: "berhasil", hasil: "berhasil" })), keputusan({ status: "berhasil" }));
  assert.deepEqual(transisiPembayaran(masukan({ status: "berhasil", hasil: "berhasil", transaksiLain: true, percobaanTerkini: false })), keputusan({ status: "berhasil", perluRefund: true, audit: "pembayaran_ganda" }));
  // Pending setelah lunas: Midtrans belum selesai memperbarui; tanpa perubahan dan tanpa catatan audit
  for (const statusPesanan of ["Baru", "Diproses", "Selesai", "Dibatalkan"] as const) {
    assert.deepEqual(transisiPembayaran(masukan({ status: "berhasil", hasil: "menunggu", statusPesanan })), keputusan({ status: "berhasil" }), statusPesanan);
  }
  // Pertentangan sungguhan tetap dicatat (sebelum maupun sesudah batas bayar)
  for (const hasil of ["gagal", "kedaluwarsa"] as const) {
    for (const sekarang of [SEBELUM_BATAS, SETELAH_BATAS]) {
      assert.deepEqual(transisiPembayaran(masukan({ status: "berhasil", hasil, statusPesanan: "Diproses", sekarang })), keputusan({ status: "berhasil", audit: "pembayaran_status_tidak_konsisten" }), hasil);
    }
  }
  assert.deepEqual(transisiPembayaran(masukan({ status: "berhasil", hasil: "dikembalikan", statusPesanan: "Selesai" })), keputusan({ status: "berhasil", audit: "pembayaran_dikembalikan" }));
  // Hasil non-lunas dari percobaan lama diabaikan tanpa catatan
  assert.deepEqual(transisiPembayaran(masukan({ status: "berhasil", hasil: "kedaluwarsa", percobaanTerkini: false })), keputusan({ status: "berhasil" }));
});

test("transisi: menunggu dan gagal", () => {
  assert.deepEqual(transisiPembayaran(masukan({ hasil: "menunggu" })), keputusan({ status: "menunggu", simpanDetail: true }));
  assert.deepEqual(transisiPembayaran(masukan({ status: "gagal", hasil: "menunggu" })), keputusan({ status: "gagal" }));
  assert.deepEqual(transisiPembayaran(masukan({ hasil: "gagal" })), keputusan({ status: "gagal", simpanDetail: true }));
  assert.deepEqual(transisiPembayaran(masukan({ hasil: "gagal", sekarang: SETELAH_BATAS })), keputusan({ status: "gagal", simpanDetail: true }));

  // Selain lunas, hasil percobaan lama tidak mengubah apa pun
  for (const hasil of ["menunggu", "gagal", "kedaluwarsa", "dikembalikan"] as const) {
    for (const sekarang of [SEBELUM_BATAS, SETELAH_BATAS]) {
      assert.deepEqual(transisiPembayaran(masukan({ hasil, percobaanTerkini: false, sekarang })), keputusan({ status: "menunggu" }), hasil);
    }
  }
  assert.deepEqual(transisiPembayaran(masukan({ hasil: "dikembalikan" })), keputusan({ status: "menunggu", audit: "pembayaran_status_tidak_konsisten" }));
});

test("transisi: transaksi kedaluwarsa setelah batas bayar lewat membatalkan pesanan Baru", () => {
  for (const sekarang of [BATAS, SETELAH_BATAS]) {
    assert.deepEqual(transisiPembayaran(masukan({ hasil: "kedaluwarsa", sekarang })), keputusan({ status: "kedaluwarsa", simpanDetail: true, batalkanPesanan: true }));
    assert.deepEqual(transisiPembayaran(masukan({ status: "gagal", hasil: "kedaluwarsa", sekarang })), keputusan({ status: "kedaluwarsa", simpanDetail: true, batalkanPesanan: true }));
  }
});

test("transisi: transaksi kedaluwarsa sebelum batas bayar atau tanpa batas: gagal, pesanan tetap Baru dan bisa dibayar lagi", () => {
  // Expiry Midtrans lebih dulu dari batas bayar
  assert.deepEqual(transisiPembayaran(masukan({ hasil: "kedaluwarsa" })), keputusan({ status: "gagal", simpanDetail: true }));
  assert.deepEqual(transisiPembayaran(masukan({ hasil: "kedaluwarsa", sekarang: new Date(BATAS.getTime() - 1000) })), keputusan({ status: "gagal", simpanDetail: true }));
  assert.deepEqual(transisiPembayaran(masukan({ status: "gagal", hasil: "kedaluwarsa" })), keputusan({ status: "gagal" }));
  // Pesanan lama tanpa batas bayar (NULL): tidak pernah dibatalkan otomatis
  for (const sekarang of [SEBELUM_BATAS, new Date("2100-01-01T00:00:00Z")]) {
    assert.deepEqual(transisiPembayaran(masukan({ hasil: "kedaluwarsa", kedaluwarsaPada: null, sekarang })), keputusan({ status: "gagal", simpanDetail: true }));
    assert.deepEqual(transisiPembayaran(masukan({ status: "gagal", hasil: "kedaluwarsa", kedaluwarsaPada: null, sekarang })), keputusan({ status: "gagal" }));
  }
  // Pesanan yang sudah bukan Baru: tidak berubah
  for (const statusPesanan of ["Diproses", "Selesai"] as const) {
    for (const sekarang of [SEBELUM_BATAS, SETELAH_BATAS]) {
      assert.deepEqual(transisiPembayaran(masukan({ hasil: "kedaluwarsa", statusPesanan, sekarang })), keputusan({ status: "menunggu" }), `${statusPesanan} ${sekarang.toISOString()}`);
    }
  }
});

test("transisi: tagihan pesanan yang sudah Dibatalkan hanya bisa berubah menjadi berhasil (perlu refund)", () => {
  for (const status of ["menunggu", "gagal", "kedaluwarsa"] as const) {
    for (const hasil of ["gagal", "kedaluwarsa"] as const) {
      for (const sekarang of [SEBELUM_BATAS, SETELAH_BATAS]) {
        assert.deepEqual(transisiPembayaran(masukan({ status, hasil, statusPesanan: "Dibatalkan", sekarang })), keputusan({ status }), `${status}/${hasil}/${sekarang.toISOString()}`);
      }
    }
    assert.deepEqual(transisiPembayaran(masukan({ status, hasil: "kedaluwarsa", statusPesanan: "Dibatalkan", kedaluwarsaPada: null })), keputusan({ status }), status);
    assert.deepEqual(
      transisiPembayaran(masukan({ status, hasil: "berhasil", statusPesanan: "Dibatalkan", sekarang: SETELAH_BATAS })),
      keputusan({ status: "berhasil", lunas: true, perluRefund: true, simpanDetail: true, audit: "pembayaran_setelah_batal" }),
      status,
    );
  }
  // Pending (halaman Snap lama dibuka lagi setelah dibatalkan): status tetap
  assert.deepEqual(transisiPembayaran(masukan({ status: "gagal", hasil: "menunggu", statusPesanan: "Dibatalkan" })), keputusan({ status: "gagal" }));
  assert.deepEqual(transisiPembayaran(masukan({ status: "kedaluwarsa", hasil: "menunggu", statusPesanan: "Dibatalkan" })), keputusan({ status: "kedaluwarsa" }));
});

// ---------- Bentuk data ----------

const bayar = (b: Partial<DataPembayaran> = {}): DataPembayaran => ({
  metode: "QRIS",
  jumlah: 58000,
  status: "menunggu",
  penyedia: "midtrans",
  referensi: "ORD-1001-mj4k2x1a",
  kode_bayar: "https://app.sandbox.midtrans.com/snap/v4/redirection/abc-123",
  kedaluwarsa_pada: new Date("2026-12-03T05:00:00Z"),
  dibayar_pada: null,
  id_transaksi: null,
  jenis_bayar: null,
  percobaan: 1,
  disinkron_pada: null,
  perlu_refund: 0,
  ...b,
});

test("lunas, bisa diproses toko, dan bisa dibatalkan pembeli", () => {
  assert.equal(sudahDibayar(1, "berhasil"), true);
  assert.equal(sudahDibayar(true, undefined), true);
  assert.equal(sudahDibayar(1, "menunggu"), false);
  assert.equal(sudahDibayar(0, "berhasil"), false);

  assert.equal(bisaDiprosesToko("COD", 0, "menunggu"), true);
  assert.equal(bisaDiprosesToko("QRIS", 0, "menunggu"), false);
  assert.equal(bisaDiprosesToko("QRIS", 1, "berhasil"), true);
  assert.equal(bisaDiprosesToko("GoPay Auto-deduct", 1, "gagal"), false);

  assert.equal(bisaDibatalkanPembeli("Baru", 0, "menunggu"), true);
  assert.equal(bisaDibatalkanPembeli("Baru", 0, null), true);
  assert.equal(bisaDibatalkanPembeli("Baru", 1, "berhasil"), false);
  assert.equal(bisaDibatalkanPembeli("Diproses", 0, "menunggu"), false);
  assert.equal(bisaDibatalkanPembeli("Dibatalkan", 0, "gagal"), false);

  const batas = new Date("2026-12-03T05:00:00Z");
  assert.equal(batasLewat(null, new Date("2100-01-01T00:00:00Z")), false);
  assert.equal(batasLewat(batas, new Date("2026-12-03T04:59:59Z")), false);
  assert.equal(batasLewat(batas, batas), true);
});

test("pembayaran untuk pembeli: tautan bayar hanya selama menunggu dan sebelum batas", () => {
  const sebelum = new Date("2026-12-03T04:00:00Z");
  const sesudah = new Date("2026-12-03T05:00:01Z");
  const baru = { status: "Baru" as const, metode: "QRIS" };

  assert.deepEqual(keDtoPembayaranPembeli(bayar(), baru, sebelum), {
    metode: "QRIS",
    jumlah: 58000,
    status: "menunggu",
    penyedia: "midtrans",
    kodeBayar: "https://app.sandbox.midtrans.com/snap/v4/redirection/abc-123",
    kedaluwarsaPada: "2026-12-03T05:00:00.000Z",
    sisaDetik: 3600,
    dibayarPada: null,
    jenisBayar: null,
    bisaDibayar: true,
    perluRefund: false,
    alasanRefund: null,
  });
  const lewat = keDtoPembayaranPembeli(bayar(), baru, sesudah);
  assert.equal(lewat.kodeBayar, null);
  assert.equal(lewat.bisaDibayar, false);

  const gagal = keDtoPembayaranPembeli(bayar({ status: "gagal" }), baru, sebelum);
  assert.equal(gagal.kodeBayar, null);
  assert.equal(gagal.bisaDibayar, true);

  const lunas = keDtoPembayaranPembeli(bayar({ status: "berhasil", dibayar_pada: new Date("2026-12-03T04:10:00Z"), jenis_bayar: "qris" }), baru, sebelum);
  assert.deepEqual([lunas.kodeBayar, lunas.bisaDibayar, lunas.dibayarPada, lunas.jenisBayar], [null, false, "2026-12-03T04:10:00.000Z", "qris"]);

  assert.equal(keDtoPembayaranPembeli(bayar(), { status: "Dibatalkan", metode: "QRIS" }, sebelum).bisaDibayar, false);
  assert.equal(keDtoPembayaranPembeli(bayar({ metode: "COD", penyedia: "manual", kode_bayar: null, kedaluwarsa_pada: null }), { status: "Baru", metode: "COD" }, sebelum).bisaDibayar, false);
  // Pesanan lama tanpa batas bayar tetap bisa dibayar
  assert.equal(keDtoPembayaranPembeli(bayar({ penyedia: "manual", kode_bayar: null, referensi: null, kedaluwarsa_pada: null }), baru, sesudah).bisaDibayar, true);
  assert.equal(keDtoPembayaranPembeli(bayar({ status: "berhasil", perlu_refund: 1 }), { status: "Dibatalkan", metode: "QRIS" }, sebelum).perluRefund, true);
  assert.equal(keDtoPembayaranPembeli(bayar({ penyedia: "lain" }), baru, sebelum).penyedia, "manual");
});

test("bisaDibayar di 2 menit terakhir: hanya bila sesi Snap yang masih terbuka bisa dibuka lagi", () => {
  const baru = { status: "Baru" as const, metode: "QRIS" };
  // Batas bayar bayar() = 05:00:00; mulaiPembayaran menolak sesi baru (409 hampirLewat) bila sisanya kurang dari 2 menit
  const sisa90Detik = new Date("2026-12-03T04:58:30Z");
  const sisaPas2Menit = new Date("2026-12-03T04:58:00Z");

  // Sesi Snap terbuka (menunggu, ada redirect_url dan order_id): tetap bisa dibuka lagi sampai sesinya berakhir (akhirSesiSnap)
  assert.equal(bisaDibayarOnline(bayar(), baru, sisa90Detik), true);
  assert.equal(keDtoPembayaranPembeli(bayar(), baru, sisa90Detik).bisaDibayar, true);
  // Butuh sesi baru: gagal, belum pernah membuka Snap, atau sesi tidak lengkap
  const butuhSesiBaru: Partial<DataPembayaran>[] = [
    { status: "gagal" },
    { status: "gagal", kode_bayar: null },
    { penyedia: "manual", kode_bayar: null, referensi: null },
    { kode_bayar: null },
    { referensi: null },
  ];
  for (const ubah of butuhSesiBaru) {
    const dto = keDtoPembayaranPembeli(bayar(ubah), baru, sisa90Detik);
    assert.equal(dto.bisaDibayar, false, JSON.stringify(ubah));
    assert.equal(dto.sisaDetik, 90, JSON.stringify(ubah));
    // Tepat 2 menit penuh masih cukup untuk sesi baru (durasiSnapMenit = 2)
    assert.equal(bisaDibayarOnline(bayar(ubah), baru, sisaPas2Menit), true, JSON.stringify(ubah));
    assert.equal(durasiSnapMenit(bayar(ubah).kedaluwarsa_pada, sisaPas2Menit, 60), 2);
    assert.equal(bisaDibayarOnline(bayar(ubah), baru, new Date(sisaPas2Menit.getTime() + 1)), false, JSON.stringify(ubah));
  }
  // Pesanan lama tanpa batas bayar tidak terkena aturan ini
  assert.equal(bisaDibayarOnline(bayar({ status: "gagal", kedaluwarsa_pada: null }), baru, sisa90Detik), true);
  // Aturan dasar tetap: COD, bukan Baru, lunas/kedaluwarsa, atau lewat batas
  assert.equal(bisaDibayarOnline(bayar(), { status: "Baru", metode: "COD" }, sisa90Detik), false);
  assert.equal(bisaDibayarOnline(bayar(), { status: "Diproses", metode: "QRIS" }, sisa90Detik), false);
  assert.equal(bisaDibayarOnline(bayar({ status: "berhasil" }), baru, sisa90Detik), false);
  assert.equal(bisaDibayarOnline(bayar({ status: "kedaluwarsa" }), baru, sisa90Detik), false);
  assert.equal(bisaDibayarOnline(bayar(), baru, new Date("2026-12-03T05:00:00Z")), false);
});

test("pembayaran untuk toko", () => {
  assert.deepEqual(keDtoPembayaranToko(bayar({ status: "berhasil", dibayar_pada: new Date("2026-12-03T04:10:00Z"), jenis_bayar: "bank_transfer", perlu_refund: 1 }), "Dibatalkan"), {
    status: "berhasil",
    penyedia: "midtrans",
    jumlah: 58000,
    dibayarPada: "2026-12-03T04:10:00.000Z",
    kedaluwarsaPada: "2026-12-03T05:00:00.000Z",
    jenisBayar: "bank_transfer",
    referensi: "ORD-1001-mj4k2x1a",
    perluRefund: true,
    alasanRefund: "setelah_batal",
  });
});

test("alasanRefund: null tanpa refund, setelah_batal untuk pesanan Dibatalkan, selain itu pembayaran_ganda", () => {
  const lunas = (perlu_refund: number | boolean) => bayar({ status: "berhasil", perlu_refund });
  for (const status of ["Baru", "Diproses", "Selesai", "Dibatalkan"] as const) {
    assert.equal(keDtoPembayaranPembeli(lunas(0), { status, metode: "QRIS" }).alasanRefund, null, status);
    assert.equal(keDtoPembayaranToko(lunas(false), status).alasanRefund, null, status);
  }
  assert.equal(keDtoPembayaranPembeli(lunas(1), { status: "Dibatalkan", metode: "QRIS" }).alasanRefund, "setelah_batal");
  assert.equal(keDtoPembayaranToko(lunas(true), "Dibatalkan").alasanRefund, "setelah_batal");
  for (const status of ["Baru", "Diproses", "Selesai"] as const) {
    assert.equal(keDtoPembayaranPembeli(lunas(1), { status, metode: "QRIS" }).alasanRefund, "pembayaran_ganda", status);
    assert.equal(keDtoPembayaranToko(lunas(1), status).alasanRefund, "pembayaran_ganda", status);
  }
});

test("sisaDetik: detik penuh sampai batas bayar menurut jam server; 0 setelah lewat; null tanpa batas", () => {
  const baru = { status: "Baru" as const, metode: "QRIS" };
  const sisa = (sekarang: string, b: Partial<DataPembayaran> = {}) => keDtoPembayaranPembeli(bayar(b), baru, new Date(sekarang)).sisaDetik;
  assert.equal(sisa("2026-12-03T04:00:00Z"), 3600);
  assert.equal(sisa("2026-12-03T04:59:58.001Z"), 1);
  assert.equal(sisa("2026-12-03T04:59:59.500Z"), 0);
  assert.equal(sisa("2026-12-03T05:00:00Z"), 0);
  assert.equal(sisa("2026-12-03T06:00:00Z"), 0);
  // Tetap mengikuti batas bayar apa pun status tagihannya (klien memakainya bersama bisaDibayar)
  assert.equal(sisa("2026-12-03T04:59:00Z", { status: "berhasil" }), 60);
  assert.equal(sisa("2026-12-03T04:00:00Z", { kedaluwarsa_pada: null }), null);
  assert.equal(sisa("2026-12-03T04:00:00Z", { metode: "COD", penyedia: "manual", kedaluwarsa_pada: null }), null);
});

test("sesi Snap dipakai ulang selama sesinya belum berakhir; pesanan lama selama perkiraan expiry Snap masih 2 menit", () => {
  const sekarang = new Date("2026-12-03T04:30:00Z");
  assert.equal(sesiBisaDipakaiUlang(bayar(), sekarang, 60), true);
  // Sesi yang sudah ada tetap dipakai ulang walau sisa waktunya kurang dari 2 menit, sampai expiry Snap-nya (sesi yang
  // dimulai tepat pada hitungan menit berakhir tepat di batas bayar); tidak setelah batas lewat
  const pas = bayar({ referensi: idPercobaanBaru("ORD-1001", new Date("2026-12-03T04:30:00.400Z")) });
  assert.equal(sesiBisaDipakaiUlang(pas, new Date("2026-12-03T04:59:30Z"), 60), true);
  assert.equal(sesiBisaDipakaiUlang(pas, new Date("2026-12-03T04:59:59.999Z"), 60), true);
  assert.equal(sesiBisaDipakaiUlang(pas, new Date("2026-12-03T05:00:00Z"), 60), false);
  assert.equal(sesiBisaDipakaiUlang(bayar(), new Date("2026-12-03T05:00:00Z"), 60), false);
  const bukanSesi: Partial<DataPembayaran>[] = [{ status: "gagal" }, { status: "berhasil" }, { status: "kedaluwarsa" }, { penyedia: "manual" }, { kode_bayar: null }, { referensi: null }];
  for (const ubah of bukanSesi) assert.equal(sesiBisaDipakaiUlang(bayar(ubah), sekarang, 60), false, JSON.stringify(ubah));

  // Pesanan lama tanpa batas bayar: expiry Snap = waktu di order_id + batas menit
  const dibuat = new Date("2026-12-03T04:00:00Z");
  const lama = (referensi: string) => bayar({ kedaluwarsa_pada: null, referensi });
  const ref = idPercobaanBaru("ORD-1001", dibuat);
  assert.equal(sesiBisaDipakaiUlang(lama(ref), new Date("2026-12-03T04:10:00Z"), 60), true);
  assert.equal(sesiBisaDipakaiUlang(lama(ref), new Date("2026-12-03T04:58:00Z"), 60), true);
  assert.equal(sesiBisaDipakaiUlang(lama(ref), new Date("2026-12-03T04:58:01Z"), 60), false);
  assert.equal(sesiBisaDipakaiUlang(lama(ref), new Date("2026-12-03T04:28:01Z"), 30), false);
  assert.equal(sesiBisaDipakaiUlang(lama(ref), new Date("2026-12-03T06:00:00Z"), 60), false);
  // Sesi dari versi lama yang memakai kode pesanan sebagai order_id: tidak diketahui umurnya, jadi diganti
  assert.equal(sesiBisaDipakaiUlang(lama("ORD-1001"), dibuat, 60), false);
});

test("cek ulang pesanan lama tanpa batas bayar setelah batal: sampai 30 menit setelah expiry Snap percobaannya", () => {
  // Sesi dimulai 04:00:00.700 (awal expiry dibulatkan ke 04:00:00), expiry Snap 60 menit: 05:00:00, dicek sampai 05:30:00
  const ref = idPercobaanBaru("ORD-1001", new Date("2026-12-03T04:00:00.700Z"));
  const pada = (iso: string, batasMenit = 60) => perluCekUlangTanpaBatas(ref, batasMenit, 30 * 60_000, Date.parse(iso));
  assert.equal(pada("2026-12-03T04:10:00Z"), true);
  assert.equal(pada("2026-12-03T05:29:59.999Z"), true);
  assert.equal(pada("2026-12-03T05:30:00Z"), false);
  // Durasi yang dipakai saat sesi dibuat (batas menit 30): expiry 04:30:00, dicek sampai 05:00:00
  assert.equal(pada("2026-12-03T04:59:59Z", 30), true);
  assert.equal(pada("2026-12-03T05:00:00Z", 30), false);
  // order_id tanpa waktu (sesi lama ber-order_id kode pesanan) atau bukan buatan idPercobaanBaru: tidak bisa dihitung
  assert.equal(perluCekUlangTanpaBatas("ORD-1001", 60, 30 * 60_000, Date.parse("2026-12-03T04:10:00Z")), false);
  assert.equal(perluCekUlangTanpaBatas("ORD-1001-zzzzzzzzz", 60, 30 * 60_000, Date.parse("2026-12-03T04:10:00Z")), false);
});

const DASAR_SNAP: MasukanSnap = {
  orderId: "ORD-1001-mj4k2x1a",
  kode: "ORD-1001",
  metode: "BCA VA",
  jumlah: 73000,
  ongkir: 8000,
  items: [
    { produkId: 7, nama: "Rawon daging", harga: 30000, qty: 2 },
    { produkId: 8, nama: "Es teh manis", harga: 5000, qty: 1 },
  ],
  kontak: { nama: "Budi Santoso", email: "budi@contoh.id", telepon: "+62 812-3456-7890" },
  namaPembeli: "Budi",
  kedaluwarsaPada: new Date("2026-12-03T05:00:00Z"),
  mulai: new Date("2026-12-03T04:00:00Z"),
  batasMenit: 60,
  urlSelesai: `http://localhost:5000/api/public/payments/midtrans/finish/ORD-1001-mj4k2x1a/${"T".repeat(32)}`,
};

test("isi permintaan Snap: alamat selesai bertanda, blok gopay hanya untuk GoPay, item dan pelanggan", () => {
  const isi = isiPermintaanSnap(DASAR_SNAP) as Record<string, any>;
  assert.deepEqual(isi.transaction_details, { order_id: "ORD-1001-mj4k2x1a", gross_amount: 73000 });
  assert.deepEqual(isi.enabled_payments, ["bca_va"]);
  assert.deepEqual(isi.expiry, { start_time: "2026-12-03 11:00:00 +0700", unit: "minute", duration: 60 });
  assert.deepEqual(isi.callbacks, { finish: DASAR_SNAP.urlSelesai });
  assert.equal("gopay" in isi, false);
  assert.deepEqual(isi.customer_details, { first_name: "Budi Santoso", email: "budi@contoh.id", phone: "081234567890" });
  assert.deepEqual(isi.item_details.map((i: { id: string }) => i.id), ["P7", "P8", "ONGKIR"]);
  assert.equal(isi.item_details.reduce((s: number, i: { price: number; quantity: number }) => s + i.price * i.quantity, 0), 73000);

  // GoPay (termasuk nama lama): blok gopay memakai alamat bertanda yang sama
  for (const metode of ["GoPay", "GoPay Auto-deduct"]) {
    const gopay = isiPermintaanSnap({ ...DASAR_SNAP, metode });
    assert.deepEqual(gopay.enabled_payments, ["gopay"]);
    assert.deepEqual(gopay.gopay, { enable_callback: true, callback_url: DASAR_SNAP.urlSelesai });
    assert.deepEqual(gopay.callbacks, { finish: DASAR_SNAP.urlSelesai });
  }
  // Metode lain tidak boleh membawa blok gopay (Midtrans menolak dengan 400)
  for (const metode of ["QRIS", "BCA VA", "Mandiri VA", "BRI VA"]) assert.equal("gopay" in isiPermintaanSnap({ ...DASAR_SNAP, metode }), false, metode);
  // Tanpa alamat publik: tanpa callbacks maupun gopay
  const tanpaUrl = isiPermintaanSnap({ ...DASAR_SNAP, metode: "GoPay", urlSelesai: null });
  assert.equal("callbacks" in tanpaUrl, false);
  assert.equal("gopay" in tanpaUrl, false);

  // Alamat selesai bertanda per percobaan
  assert.equal(
    alamatHalamanSelesai("http://localhost:5000", "ORD-1001-mj4k2x1a", "abc_DEF-123"),
    "http://localhost:5000/api/public/payments/midtrans/finish/ORD-1001-mj4k2x1a/abc_DEF-123",
  );

  // Pelanggan: nama maks. 30, email/telepon hanya bila wajar, cadangan nama pesanan lalu "Pembeli"
  assert.deepEqual(pelangganMidtrans(null, "  Pembeli Pesanan  "), { first_name: "Pembeli Pesanan" });
  assert.deepEqual(pelangganMidtrans({ nama: "", email: "bukan-email", telepon: "12" }, ""), { first_name: "Pembeli" });
  assert.equal(pelangganMidtrans({ nama: "N".repeat(40), email: null, telepon: null }, "x").first_name.length, 30);
});

test("isi permintaan Snap: durasi = menit penuh sisa batas bayar; pesanan lama memakai batas menit; kurang dari 2 menit ditolak", () => {
  const mulai = DASAR_SNAP.mulai;
  const batas = (detik: number) => new Date(mulai.getTime() + detik * 1000);
  const durasi = (detik: number) => (isiPermintaanSnap({ ...DASAR_SNAP, kedaluwarsaPada: batas(detik) }).expiry as { duration: number }).duration;
  assert.equal(durasi(3600), 60);
  assert.equal(durasi(3599), 59);
  assert.equal(durasi(179), 2);
  assert.equal(durasi(120), 2);
  // Expiry Snap (start_time + durasi) tidak pernah melewati batas bayar
  for (let detik = 120; detik <= 2 * 86_400; detik += 61) {
    const d = durasiSnapMenit(batas(detik), mulai, 60);
    assert.ok(d >= 2 && mulai.getTime() + d * 60_000 <= batas(detik).getTime() && mulai.getTime() + (d + 1) * 60_000 > batas(detik).getTime(), String(detik));
  }
  // Pesanan lama tanpa batas bayar: durasi = batasBayarMenit()
  assert.equal((isiPermintaanSnap({ ...DASAR_SNAP, kedaluwarsaPada: null }).expiry as { duration: number }).duration, 60);
  assert.equal((isiPermintaanSnap({ ...DASAR_SNAP, kedaluwarsaPada: null, batasMenit: 45 }).expiry as { duration: number }).duration, 45);
  // Kurang dari 2 menit penuh, atau batas sudah lewat: sesi tidak dibuat
  const hampirLewat = (e: unknown) => e instanceof GalatPembayaran && e.status === 409 && e.message === PESAN_BAYAR.hampirLewat;
  for (const detik of [119, 60, 1, 0, -30]) {
    assert.throws(() => isiPermintaanSnap({ ...DASAR_SNAP, kedaluwarsaPada: batas(detik) }), hampirLewat, String(detik));
    assert.throws(() => durasiSnapMenit(batas(detik), mulai, 60), hampirLewat, String(detik));
  }
  assert.equal(PESAN_BAYAR.hampirLewat, "Batas waktu pembayaran hampir habis, jadi pesanan tidak bisa dibayar lagi. Pesanan akan dibatalkan otomatis.");
});

test("akhir sesi Snap dihitung dari order_id (0-59 detik sebelum batas bayar); sesudahnya sesi tidak ditawarkan maupun dipakai ulang", () => {
  const batas = new Date("2026-12-03T05:00:00Z");
  const baru = { status: "Baru" as const, metode: "QRIS" };
  // Pembeli mengetuk Bayar 04:20:30.250: expiry Snap mulai 04:20:30 selama 39 menit penuh, jadi sesinya berakhir 04:59:30
  const dibuat = Date.parse("2026-12-03T04:20:30.250Z");
  const referensi = idPercobaanBaru("ORD-1001", dibuat);
  const sesi = bayar({ referensi, kedaluwarsa_pada: batas });
  const isi = isiPermintaanSnap({ ...DASAR_SNAP, orderId: referensi, kedaluwarsaPada: batas, mulai: awalSesiSnap(dibuat) });
  assert.deepEqual(isi.expiry, { start_time: "2026-12-03 11:20:30 +0700", unit: "minute", duration: 39 });
  assert.equal(akhirSesiSnap(sesi, new Date("2026-12-03T04:30:00Z"))?.toISOString(), "2026-12-03T04:59:30.000Z");

  // Sebelum sesi berakhir: tautan bayar ada, bisa dibayar, dan POST memakai ulang sesinya
  const sebelum = new Date("2026-12-03T04:59:29.999Z");
  const dtoSebelum = keDtoPembayaranPembeli(sesi, baru, sebelum);
  assert.deepEqual([dtoSebelum.kodeBayar, dtoSebelum.bisaDibayar, dtoSebelum.sisaDetik], [sesi.kode_bayar, true, 30]);
  assert.equal(sesiBisaDipakaiUlang(sesi, sebelum, 60), true);
  // Sejak sesi berakhir sampai batas bayar: halaman Snap tidak bisa dibayar lagi dan sisa waktunya kurang dari 2 menit
  // untuk sesi baru (POST menjawab 409 hampirLewat), jadi tidak ada tautan maupun tombol bayar
  for (const [waktu, sisaDetik] of [["2026-12-03T04:59:30Z", 30], ["2026-12-03T04:59:45Z", 15]] as const) {
    const t = new Date(waktu);
    const dto = keDtoPembayaranPembeli(sesi, baru, t);
    assert.deepEqual([dto.status, dto.kodeBayar, dto.bisaDibayar, dto.sisaDetik], ["menunggu", null, false, sisaDetik], waktu);
    assert.equal(bisaDibayarOnline(sesi, baru, t), false, waktu);
    assert.equal(sesiBisaDipakaiUlang(sesi, t, 60), false, waktu);
  }

  // Sesi yang dimulai tepat pada hitungan menit berakhir tepat di batas bayar
  const t = new Date("2026-12-03T04:45:00Z");
  assert.equal(akhirSesiSnap(bayar({ referensi: idPercobaanBaru("ORD-1001", Date.parse("2026-12-03T04:30:00.999Z")), kedaluwarsa_pada: batas }), t)?.toISOString(), batas.toISOString());
  // order_id lama (kode pesanan) atau tanpa referensi: batas bayar itu sendiri; tanpa batas bayar: null
  assert.equal(akhirSesiSnap(bayar({ referensi: "ORD-1001", kedaluwarsa_pada: batas }), t)?.toISOString(), batas.toISOString());
  assert.equal(akhirSesiSnap(bayar({ referensi: null, kedaluwarsa_pada: batas }), t)?.toISOString(), batas.toISOString());
  assert.equal(akhirSesiSnap(bayar({ kedaluwarsa_pada: null }), t), null);

  // Untuk saat mulai mana pun: akhir sesi = start_time + durasi permintaan Snap, tidak melewati batas bayar, kurang dari 1 menit sebelumnya
  for (let ms = batas.getTime() - 2 * 3_600_000; ms <= batas.getTime() - SISA_MIN_SESI_MS; ms += 7_919) {
    const mulai = awalSesiSnap(ms);
    const akhir = akhirSesiSnap({ referensi: idPercobaanBaru("ORD-1001", ms), kedaluwarsa_pada: batas }, new Date(ms))!.getTime();
    assert.equal(akhir, mulai.getTime() + durasiSnapMenit(batas, mulai, 60) * 60_000, String(ms));
    assert.ok(akhir <= batas.getTime() && batas.getTime() - akhir < 60_000, String(ms));
  }
});

test("alamat halaman selesai Snap", () => {
  const dasar = { protokol: "http", produksi: false, apiPublicUrl: "https://api.pasar.id/" };
  assert.equal(basisPublikDari({ ...dasar, host: "localhost:5000" }), "http://localhost:5000");
  assert.equal(basisPublikDari({ ...dasar, host: "127.0.0.1:5000" }), "http://127.0.0.1:5000");
  assert.equal(basisPublikDari({ ...dasar, host: "10.0.2.2:5000" }), "http://10.0.2.2:5000");
  assert.equal(basisPublikDari({ ...dasar, host: "LOCALHOST" }), "http://LOCALHOST");
  // Host lain atau production: API_PUBLIC_URL (tanpa garis miring akhir)
  assert.equal(basisPublikDari({ ...dasar, host: "192.168.1.5:5000" }), "https://api.pasar.id");
  assert.equal(basisPublikDari({ ...dasar, host: "localhost:5000", produksi: true }), "https://api.pasar.id");
  assert.equal(basisPublikDari({ ...dasar, host: "localhost.evil.com" }), "https://api.pasar.id");
  // Tanpa keduanya: callbacks.finish tidak dikirim
  assert.equal(basisPublikDari({ ...dasar, host: "192.168.1.5:5000", apiPublicUrl: undefined }), null);
  assert.equal(basisPublikDari({ ...dasar, host: "192.168.1.5:5000", apiPublicUrl: "  " }), null);
});

test("halaman selesai: nilai di-escape, skrip ber-nonce, dan tutup otomatis hanya bila lunas", () => {
  const lunas = halamanSelesaiHtml({ kode: "ORD-1001", status: "berhasil", statusPesanan: "Baru", perluRefund: false }, "nonce123");
  assert.match(lunas, /Pembayaran berhasil/);
  assert.match(lunas, /<script nonce="nonce123">/);
  assert.match(lunas, /Tutup halaman ini/);
  assert.match(lunas, /window\.close\(\); }, 4000\)/);
  assert.equal((lunas.match(/<script/g) ?? []).length, 1);
  assert.doesNotMatch(lunas, /onclick=/i);

  const menunggu = halamanSelesaiHtml({ kode: "ORD-1001", status: "menunggu", statusPesanan: "Baru", perluRefund: false }, "n");
  assert.match(menunggu, /Menunggu pembayaran/);
  assert.doesNotMatch(menunggu, /4000/);

  assert.match(halamanSelesaiHtml({ kode: "ORD-1001", status: "kedaluwarsa", statusPesanan: "Dibatalkan", perluRefund: false }, "n"), /Batas waktu pembayaran habis/);
  const setelahBatal = halamanSelesaiHtml({ kode: "ORD-1001", status: "berhasil", statusPesanan: "Dibatalkan", perluRefund: true }, "n");
  assert.match(setelahBatal, /<h1>Pembayaran diterima<\/h1>/);
  assert.match(setelahBatal, /masuk setelah pesanan dibatalkan\. Admin pasar akan memproses pengembalian dana\./);
  assert.match(setelahBatal, /4000/);
  assert.match(halamanSelesaiHtml(null, "n"), /Pesanan tidak ditemukan/);

  // Gagal: ajakan bayar lagi hanya selama masih bisa dibayar (bukan di 2 menit terakhir tanpa sesi terbuka)
  const gagal = (bisaBayarLagi?: boolean) => halamanSelesaiHtml({ kode: "ORD-1001", status: "gagal", statusPesanan: "Baru", perluRefund: false, bisaBayarLagi }, "n");
  for (const bisa of [true, undefined]) {
    assert.match(gagal(bisa), /<h1>Pembayaran belum berhasil<\/h1>/);
    assert.match(gagal(bisa), /Kamu bisa mencoba bayar lagi dari aplikasi selama batas waktu belum lewat\./);
  }
  assert.match(gagal(false), /<h1>Pembayaran belum berhasil<\/h1>/);
  assert.match(gagal(false), /batas waktu pembayaran hampir habis\. Pesanan akan dibatalkan otomatis\./);
  assert.doesNotMatch(gagal(false), /mencoba bayar lagi/);

  // Pembayaran ganda pada pesanan yang masih berjalan: tetap "Pembayaran berhasil" dan tutup otomatis
  for (const statusPesanan of ["Baru", "Diproses", "Selesai"] as const) {
    const ganda = halamanSelesaiHtml({ kode: "ORD-1001", status: "berhasil", statusPesanan, perluRefund: true }, "n");
    assert.match(ganda, /<h1>Pembayaran berhasil<\/h1>/, statusPesanan);
    assert.match(ganda, /<p>Terdeteksi pembayaran ganda untuk pesanan ini\. Kelebihan dana akan dikembalikan oleh admin pasar\.<\/p>/, statusPesanan);
    assert.match(ganda, /window\.close\(\); }, 4000\)/, statusPesanan);
    assert.doesNotMatch(ganda, /setelah pesanan dibatalkan/, statusPesanan);
  }

  // Halaman umum (alamat lama tanpa tanda, atau tanda salah): tanpa data pesanan
  const umum = halamanUmumHtml("nonceUmum");
  assert.match(umum, /<title>Kembali ke aplikasi - Pasar Oro-Oro Dowo<\/title>/);
  assert.match(umum, /<h1>Kembali ke aplikasi<\/h1>/);
  assert.match(umum, /<p>Status pembayaran bisa dilihat di aplikasi Pasar Oro-Oro Dowo\.<\/p>/);
  assert.match(umum, /<button type="button" id="tutup">Tutup halaman ini<\/button>/);
  assert.match(umum, /<script nonce="nonceUmum">/);
  assert.equal((umum.match(/<script/g) ?? []).length, 1);
  assert.doesNotMatch(umum, /4000/);
  assert.doesNotMatch(umum, /Pesanan <span/);
  assert.doesNotMatch(umum, /Silakan kembali/);

  const jahat = halamanSelesaiHtml({ kode: `<img src=x onerror="alert(1)">`, status: "gagal", statusPesanan: "Baru", perluRefund: false }, `"><script>`);
  assert.doesNotMatch(jahat, /<img/);
  assert.match(jahat, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.match(jahat, /<script nonce="&quot;&gt;&lt;script&gt;">/);
});

// ---------- Klien HTTP (fetch tiruan) ----------

interface Panggilan {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

function tiruFetch(balas: (p: Panggilan) => { status: number; body?: unknown } | Error): Panggilan[] {
  const daftar: Panggilan[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const p: Panggilan = {
      url: String(input),
      method: init?.method ?? "GET",
      headers: Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>)),
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    };
    daftar.push(p);
    const hasil = balas(p);
    if (hasil instanceof Error) throw hasil;
    return new Response(hasil.body === undefined ? "" : JSON.stringify(hasil.body), { status: hasil.status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return daftar;
}

test("Snap: header Basic server key, X-Override-Notification, dan galat tanpa kunci", async () => {
  aturEnv({ MIDTRANS_SERVER_KEY: KUNCI, MIDTRANS_IS_PRODUCTION: "false", MIDTRANS_NOTIFICATION_URL: "https://tunnel.contoh.id/notif" });
  const panggilan = tiruFetch(() => ({ status: 201, body: { token: "tok-1", redirect_url: "https://app.sandbox.midtrans.com/snap/v4/redirection/tok-1" } }));
  const hasil = await buatTransaksiSnap({ transaction_details: { order_id: "ORD-1-abc", gross_amount: 1000 } });
  assert.deepEqual(hasil, { token: "tok-1", redirect_url: "https://app.sandbox.midtrans.com/snap/v4/redirection/tok-1" });
  assert.equal(panggilan[0].url, "https://app.sandbox.midtrans.com/snap/v1/transactions");
  assert.equal(panggilan[0].method, "POST");
  assert.equal(panggilan[0].headers.Authorization, `Basic ${Buffer.from(`${KUNCI}:`).toString("base64")}`);
  assert.equal(panggilan[0].headers["X-Override-Notification"], "https://tunnel.contoh.id/notif");
  assert.deepEqual(panggilan[0].body, { transaction_details: { order_id: "ORD-1-abc", gross_amount: 1000 } });

  tiruFetch(() => ({ status: 401, body: { error_messages: [`Access denied, key ${KUNCI} tidak cocok`] } }));
  const galat = await buatTransaksiSnap({}).catch((e: unknown) => e);
  assert.ok(galat instanceof GalatMidtrans);
  assert.equal(galat.httpStatus, 401);
  assert.deepEqual(galat.pesan, ["Access denied, key [REDACTED] tidak cocok"]);
  assert.doesNotMatch(inspect(galat, { depth: 5 }), new RegExp(KUNCI));
  assert.doesNotMatch(JSON.stringify(galat), new RegExp(KUNCI));
  assert.doesNotMatch(inspect(galat, { depth: 5 }), /Basic /);
});

test("status transaksi: 404 berarti belum ada transaksi; order_id di-encode", async () => {
  aturEnv({ MIDTRANS_SERVER_KEY: KUNCI });
  const panggilan = tiruFetch(() => ({ status: 404, body: { status_code: "404", status_message: "Transaction doesn't exist." } }));
  assert.equal(await statusTransaksi("ORD-1/x?y"), null);
  assert.equal(panggilan[0].url, "https://api.sandbox.midtrans.com/v2/ORD-1%2Fx%3Fy/status");

  tiruFetch(() => ({ status: 200, body: { status_code: "404", status_message: "Transaction doesn't exist." } }));
  assert.equal(await statusTransaksi("ORD-1-abc"), null);

  tiruFetch(() => ({
    status: 200,
    body: {
      status_code: "200",
      transaction_status: "settlement",
      order_id: "ORD-1-abc",
      gross_amount: "58000.00",
      payment_type: "qris",
      transaction_id: "trx-1",
      settlement_time: "2026-12-03 11:05:00",
      fraud_status: "accept",
    },
  }));
  assert.deepEqual(await statusTransaksi("ORD-1-abc"), {
    order_id: "ORD-1-abc",
    transaction_status: "settlement",
    fraud_status: "accept",
    status_code: "200",
    gross_amount: "58000.00",
    payment_type: "qris",
    transaction_id: "trx-1",
    transaction_time: undefined,
    settlement_time: "2026-12-03 11:05:00",
  });

  // Gaya lama Midtrans: HTTP 200 dengan status_code galat di isi balasan
  tiruFetch(() => ({ status: 200, body: { status_code: "401", status_message: "Unknown merchant server key" } }));
  await assert.rejects(statusTransaksi("ORD-1-abc"), (e: unknown) => e instanceof GalatMidtrans && e.jenis === "ditolak" && e.pesan[0] === "Unknown merchant server key");

  tiruFetch(() => ({ status: 200, body: { pesan: "bukan balasan Midtrans" } }));
  await assert.rejects(statusTransaksi("ORD-1-abc"), (e: unknown) => e instanceof GalatMidtrans && e.jenis === "balasan_tidak_valid");

  tiruFetch(() => ({ status: 500, body: { status_message: "Internal error" } }));
  await assert.rejects(statusTransaksi("ORD-1-abc"), (e: unknown) => e instanceof GalatMidtrans && e.httpStatus === 500 && e.jenis === "ditolak");
});

test("cancel dan expire: 404/412 tanpa perubahan, galat jaringan dan batas waktu", async () => {
  aturEnv({ MIDTRANS_SERVER_KEY: KUNCI, MIDTRANS_IS_PRODUCTION: "true" });
  const panggilan = tiruFetch(() => ({ status: 200, body: { status_code: "200", transaction_status: "cancel" } }));
  assert.equal(await batalkanTransaksi("ORD-1-abc"), true);
  assert.equal(panggilan[0].url, "https://api.midtrans.com/v2/ORD-1-abc/cancel");
  assert.equal(panggilan[0].method, "POST");

  tiruFetch(() => ({ status: 200, body: { status_code: "407", transaction_status: "expire" } }));
  assert.equal(await kedaluwarsakanTransaksi("ORD-1-abc"), true);

  for (const balasan of [{ status: 404 }, { status: 412 }, { status: 200, body: { status_code: "412" } }, { status: 200, body: { status_code: "404" } }]) {
    tiruFetch(() => balasan);
    assert.equal(await batalkanTransaksi("ORD-1-abc"), false, JSON.stringify(balasan));
    assert.equal(await kedaluwarsakanTransaksi("ORD-1-abc"), false, JSON.stringify(balasan));
  }

  tiruFetch(() => ({ status: 401, body: { status_message: "Unauthorized" } }));
  await assert.rejects(batalkanTransaksi("ORD-1-abc"), (e: unknown) => e instanceof GalatMidtrans && e.httpStatus === 401 && e.jenis === "ditolak");

  // Akun yang tidak diizinkan cancel/expire: Midtrans sandbox menjawab 403 {"error":"Access denied"}, juga untuk
  // transaksi yang ada dan masih pending (teramati 2026-12-03)
  tiruFetch(() => ({ status: 403, body: { error: "Access denied" } }));
  for (const ubah of [batalkanTransaksi, kedaluwarsakanTransaksi]) {
    await assert.rejects(ubah("ORD-1-abc"), (e: unknown) => e instanceof GalatMidtrans && e.httpStatus === 403 && e.jenis === "akses_ditolak" && e.pesan[0] === "Access denied");
  }

  tiruFetch(() => new DOMException("The operation was aborted due to timeout", "TimeoutError"));
  await assert.rejects(statusTransaksi("ORD-1-abc"), (e: unknown) => e instanceof GalatMidtrans && e.jenis === "batas_waktu" && e.httpStatus === null);

  tiruFetch(() => Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } }));
  await assert.rejects(statusTransaksi("ORD-1-abc"), (e: unknown) => e instanceof GalatMidtrans && e.jenis === "jaringan" && e.pesan[0] === "ENOTFOUND");

  aturEnv({});
  await assert.rejects(statusTransaksi("ORD-1-abc"), (e: unknown) => e instanceof GalatMidtrans && e.jenis === "belum_diatur");
});

test("tutup halaman Snap: POST /snap/v1/transactions/{token}/cancel; sudah tertutup, token tak dikenal, dan galat", async () => {
  aturEnv({ MIDTRANS_SERVER_KEY: KUNCI, MIDTRANS_IS_PRODUCTION: "false" });
  const panggilan = tiruFetch(() => ({ status: 200, body: { canceled_at: "2026-12-03T03:48:37.045Z" } }));
  assert.equal(await batalkanSesiSnap("tok/1?x"), true);
  assert.equal(panggilan[0].url, "https://app.sandbox.midtrans.com/snap/v1/transactions/tok%2F1%3Fx/cancel");
  assert.equal(panggilan[0].method, "POST");
  assert.equal(panggilan[0].headers.Authorization, `Basic ${Buffer.from(`${KUNCI}:`).toString("base64")}`);
  assert.equal(panggilan[0].headers["Content-Type"], "application/json");
  assert.equal(panggilan[0].body, undefined);

  // Contoh balasan galat di dokumentasi Midtrans (kode HTTP-nya tidak disebutkan, jadi isi pesannya yang dicocokkan)
  for (const status of [400, 404, 409, 412]) {
    tiruFetch(() => ({ status, body: { error_messages: ["token already canceled"] } }));
    assert.equal(await batalkanSesiSnap("tok-1"), true, `sudah tertutup ${status}`);
    tiruFetch(() => ({ status, body: { error_messages: ["token not found"] } }));
    assert.equal(await batalkanSesiSnap("tok-1"), false, `token tak dikenal ${status}`);
    tiruFetch(() => ({ status, body: { error_messages: ["Transaction is on progress"] } }));
    assert.equal(await batalkanSesiSnap("tok-1"), false, `transaksi berjalan ${status}`);
  }

  tiruFetch(() => ({ status: 401, body: { error_messages: [`Access denied, key ${KUNCI} tidak cocok`] } }));
  await assert.rejects(batalkanSesiSnap("tok-1"), (e: unknown) => e instanceof GalatMidtrans && e.httpStatus === 401 && e.jenis === "ditolak" && e.pesan[0] === "Access denied, key [REDACTED] tidak cocok");
  tiruFetch(() => ({ status: 200, body: { pesan: "bukan balasan Midtrans" } }));
  await assert.rejects(batalkanSesiSnap("tok-1"), (e: unknown) => e instanceof GalatMidtrans && e.jenis === "balasan_tidak_valid");
  tiruFetch(() => Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } }));
  await assert.rejects(batalkanSesiSnap("tok-1"), (e: unknown) => e instanceof GalatMidtrans && e.jenis === "jaringan");
});
