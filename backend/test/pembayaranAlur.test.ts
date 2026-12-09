import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { PoolConnection } from "mysql2/promise";
import pool from "../src/db";
import { LogAuditModel } from "../src/models/logAuditModel";
import { PembayaranModel, type PesananDanBayar } from "../src/models/pembayaranModel";
import { logger } from "../src/services/logger";
import { idPercobaanBaru } from "../src/services/midtrans";
import { batalkanPesanan, kedaluwarsakanJikaLewat, mulaiPembayaran, sapuPembayaran } from "../src/services/pembayaran";
import { GalatPembayaran, PESAN_BAYAR } from "../src/services/pembayaranStatus";

// Alur layanan pembayaran (pembatalan pembeli/toko, batas bayar, penyapu, penggantian sesi pesanan lama) dengan database
// tiruan di memori (metode PembayaranModel dan LogAuditModel.catat diganti) dan Midtrans tiruan (fetch diganti). Tidak ada
// koneksi MySQL maupun panggilan jaringan sungguhan: pool MySQL dipasangi pengaman yang langsung gagal bila tersentuh, dan
// fetch tiruan menolak alamat selain Midtrans sandbox tanpa pernah meneruskannya.

const P = pool as unknown as Record<string, unknown>;
for (const nama of ["query", "execute", "getConnection"]) {
  P[nama] = async () => {
    throw new Error(`Uji alur pembayaran tidak boleh memakai MySQL sungguhan (pool.${nama})`);
  };
}

const ENV = { MIDTRANS_SERVER_KEY: "SB-Mid-server-UJI-alur", MIDTRANS_IS_PRODUCTION: "false", MIDTRANS_BATAS_BAYAR_MENIT: "60" } as const;
const ENV_LAIN = ["MIDTRANS_NOTIFICATION_URL", "MIDTRANS_SIGNATURE_KEY"] as const;
const envAwal = Object.fromEntries([...Object.keys(ENV), ...ENV_LAIN].map((k) => [k, process.env[k]]));
const levelAwal = logger.level;

before(() => {
  Object.assign(process.env, ENV);
  for (const k of ENV_LAIN) delete process.env[k];
  logger.level = "silent";
});
after(() => {
  for (const [k, v] of Object.entries(envAwal)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  logger.level = levelAwal;
});

// ---------- Database tiruan (satu pesanan) ----------

type StatusBayar = "menunggu" | "berhasil" | "gagal" | "kedaluwarsa";
type StatusPesanan = "Baru" | "Diproses" | "Selesai" | "Dibatalkan";
interface Keadaan {
  pesanan: { id: number; kode: string; toko_id: number; pembeli_id: number; pembeli: string; metode: string; lunas: number; status: StatusPesanan; total: number; ongkir: number };
  bayar: {
    pesanan_id: number;
    metode: string;
    jumlah: number;
    status: StatusBayar;
    penyedia: string;
    referensi: string | null;
    kode_bayar: string | null;
    kedaluwarsa_pada: Date | null;
    dibayar_pada: Date | null;
    id_transaksi: string | null;
    jenis_bayar: string | null;
    percobaan: number;
    disinkron_pada: Date | null;
    perlu_refund: number;
  };
  /** Jumlah stok yang sudah dikembalikan */
  stok: number;
}

const TOKEN = "0b5c9d1e-1111-2222-3333-444455556666";
const TOKEN_BARU = "7f3a2b1c-aaaa-bbbb-cccc-ddddeeeeffff";
let db: Keadaan;
/** Urutan kejadian: panggilan Midtrans, commit database yang mengubah status pesanan, dan catatan audit. */
const jejak: string[] = [];
const audit: { aksi: string; detail: string | null }[] = [];
/** Galat yang dilempar saat stok dikembalikan (satu per transaksi pembatalan berikutnya), mis. deadlock. */
let galatStok: Error[] = [];

const salin = () => structuredClone({ pesanan: db.pesanan, bayar: db.bayar }) as unknown as PesananDanBayar;

const koneksi = {
  async query(sql: string, params: unknown[]) {
    const s = sql.replace(/\s+/g, " ").trim();
    if (s.startsWith("UPDATE pesanan SET status = 'Dibatalkan'")) {
      if (db.pesanan.status !== "Baru") return [{ affectedRows: 0 }];
      db.pesanan.status = "Dibatalkan";
      return [{ affectedRows: 1 }];
    }
    if (s.startsWith("UPDATE produk p JOIN pesanan_item")) {
      const galat = galatStok.shift();
      if (galat) throw galat;
      db.stok += 1;
      return [{ affectedRows: 1 }];
    }
    if (s.startsWith("UPDATE pembayaran SET status = ? WHERE pesanan_id = ? AND status IN (?)")) {
      const [status, , lama] = params as [StatusBayar, number, string[]];
      if (lama.includes(db.bayar.status)) db.bayar.status = status;
      return [{ affectedRows: 1 }];
    }
    throw new Error(`SQL tak terduga: ${s}`);
  },
} as unknown as PoolConnection;

const M = PembayaranModel as unknown as Record<string, unknown>;
M.baca = async () => salin();
M.bacaMilikPembeli = async () => salin();
// Kunci baris: transaksi berjalan satu per satu; galat = rollback ke keadaan sebelum transaksi
let rantaiKunci: Promise<unknown> = Promise.resolve();
M.dalamKunci = async (_id: number, fn: (c: PoolConnection, k: PesananDanBayar) => Promise<unknown>) => {
  const giliran = rantaiKunci.then(async () => {
    const cadangan = structuredClone(db);
    try {
      const hasil = await fn(koneksi, salin());
      if (db.pesanan.status !== cadangan.pesanan.status) jejak.push(`commit:${db.pesanan.status}`);
      return hasil;
    } catch (error) {
      db = cadangan;
      throw error;
    }
  });
  rantaiKunci = giliran.then(
    () => undefined,
    () => undefined,
  );
  return giliran;
};
M.terapkan = async (_c: unknown, _id: number, u: { status: StatusBayar; dibayarPada: Date | null; jenisBayar: string | null; idTransaksi: string | null; perluRefund: boolean; referensi: string | null; disinkronPada: Date }) => {
  const b = db.bayar;
  b.status = u.status;
  b.dibayar_pada = b.dibayar_pada ?? u.dibayarPada;
  if (u.dibayarPada !== null) b.penyedia = "midtrans";
  b.jenis_bayar = u.jenisBayar ?? b.jenis_bayar;
  b.id_transaksi = u.idTransaksi ?? b.id_transaksi;
  if (u.perluRefund) b.perlu_refund = 1;
  b.referensi = u.referensi ?? b.referensi;
  b.disinkron_pada = u.disinkronPada;
};
M.tandaiPesananLunas = async () => {
  db.pesanan.lunas = 1;
};
M.klaimSinkron = async (_id: number, sekarang: Date, sebelum: Date) => {
  if (db.bayar.disinkron_pada === null || db.bayar.disinkron_pada <= sebelum) {
    db.bayar.disinkron_pada = sekarang;
    return true;
  }
  return false;
};
M.simpanSesi = async (_c: unknown, _id: number, s: { referensi: string; kodeBayar: string; waktu: Date }) => {
  Object.assign(db.bayar, { penyedia: "midtrans", referensi: s.referensi, kode_bayar: s.kodeBayar, status: "menunggu", percobaan: db.bayar.percobaan + 1, jenis_bayar: null, id_transaksi: null, disinkron_pada: s.waktu });
  jejak.push("simpan_sesi");
};
M.itemUntukSnap = async () => [{ produkId: 7, nama: "Rawon daging", harga: 50_000, qty: 1 }];
M.kontakUntukSnap = async () => ({ nama: "Pembeli Uji", email: null, telepon: null });
// Penyapu: sama dengan klausa WHERE di pembayaranModel.ts
M.perluSinkron = async (_n: number, sebelum: Date) => {
  const b = db.bayar;
  return b.penyedia === "midtrans" && b.status === "menunggu" && b.referensi !== null && (b.disinkron_pada === null || b.disinkron_pada < sebelum) ? [db.pesanan.id] : [];
};
const batalMidtrans = () => db.bayar.penyedia === "midtrans" && (db.bayar.status === "gagal" || db.bayar.status === "kedaluwarsa") && db.bayar.referensi !== null && db.pesanan.status === "Dibatalkan";
M.perluCekSetelahBatal = async (_n: number, batasBayarSejak: Date, sinkronSebelum: Date) => {
  const b = db.bayar;
  return batalMidtrans() && b.kedaluwarsa_pada !== null && b.kedaluwarsa_pada > batasBayarSejak && (b.disinkron_pada === null || b.disinkron_pada < sinkronSebelum) ? [db.pesanan.id] : [];
};
M.perluCekSetelahBatalTanpaBatas = async (_n: number, sinkronSejak: Date, sinkronSebelum: Date) => {
  const b = db.bayar;
  return batalMidtrans() && b.kedaluwarsa_pada === null && b.disinkron_pada !== null && b.disinkron_pada >= sinkronSejak && b.disinkron_pada < sinkronSebelum
    ? [{ pesananId: db.pesanan.id, referensi: b.referensi! }]
    : [];
};
M.lewatBatas = async (_n: number, sekarang: Date) => {
  const b = db.bayar;
  return b.kedaluwarsa_pada !== null && b.kedaluwarsa_pada < sekarang && (b.status === "menunggu" || b.status === "gagal") && db.pesanan.status === "Baru" && db.pesanan.metode !== "COD" ? [db.pesanan.id] : [];
};
(LogAuditModel as unknown as Record<string, unknown>).catat = async (_u: number | null, aksi: string, _objek: string, _id: number | null, detail: string | null) => {
  audit.push({ aksi, detail });
  jejak.push(`audit:${aksi}`);
};

// ---------- Midtrans tiruan ----------

interface Jawaban {
  http: number;
  body: unknown;
}
const AKSES_DITOLAK: Jawaban = { http: 403, body: { error: "Access denied" } };
const TIDAK_BISA_DIUBAH: Jawaban = { http: 412, body: { status_code: "412", status_message: "Transaction status cannot be updated" } };
const KODE_STATUS: Record<string, string> = { pending: "201", settlement: "200", expire: "407", cancel: "200" };

let mt: {
  /** Status transaksi percobaan terkini; "tidak_ada" = pembeli belum memilih metode di halaman Snap */
  status: "tidak_ada" | "pending" | "settlement" | "expire" | "cancel";
  /** Paksa GET status menjawab galat HTTP ini (mis. 500) */
  galatStatus: number | null;
  cancel: () => Jawaban;
  expire: () => Jawaban;
};

globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(String(input));
  if (url.host !== "api.sandbox.midtrans.com" && url.host !== "app.sandbox.midtrans.com") throw new Error(`Alamat tak terduga: ${url.host}`);
  const metode = init?.method ?? "GET";
  const balas = (j: Jawaban) => new Response(JSON.stringify(j.body), { status: j.http, headers: { "Content-Type": "application/json" } });
  const v2 = /^\/v2\/([^/]+)\/(status|cancel|expire)$/.exec(url.pathname);
  if (v2 && metode === "GET" && v2[2] === "status") {
    jejak.push("status");
    if (mt.galatStatus !== null) return balas({ http: mt.galatStatus, body: { status_message: "Internal server error" } });
    if (mt.status === "tidak_ada") return balas({ http: 404, body: { status_code: "404", status_message: "Transaction doesn't exist." } });
    return balas({
      http: 200,
      body: {
        status_code: KODE_STATUS[mt.status],
        transaction_status: mt.status,
        order_id: decodeURIComponent(v2[1]),
        gross_amount: `${db.bayar.jumlah}.00`,
        payment_type: "bank_transfer",
        transaction_id: "trx-uji-1",
        ...(mt.status === "settlement" ? { settlement_time: "2026-12-03 10:00:00" } : {}),
      },
    });
  }
  if (v2 && metode === "POST" && v2[2] === "cancel") {
    jejak.push("cancel");
    return balas(mt.cancel());
  }
  if (v2 && metode === "POST" && v2[2] === "expire") {
    jejak.push("expire");
    return balas(mt.expire());
  }
  if (metode === "POST" && url.pathname === `/snap/v1/transactions/${TOKEN}/cancel`) {
    jejak.push("tutup_halaman");
    return balas({ http: 200, body: { canceled_at: new Date().toISOString() } });
  }
  if (metode === "POST" && url.pathname === "/snap/v1/transactions") {
    jejak.push("buat_sesi");
    return balas({ http: 201, body: { token: TOKEN_BARU, redirect_url: `https://app.sandbox.midtrans.com/snap/v4/redirection/${TOKEN_BARU}` } });
  }
  throw new Error(`Panggilan Midtrans tak terduga: ${metode} ${url.pathname}`);
}) as typeof fetch;

// ---------- Keadaan awal ----------

const MENIT = 60_000;
const detik = (ms: number) => new Date(Math.floor(ms / 1000) * 1000);

/**
 * Satu pesanan BCA VA Rp58.000 dengan sesi Snap yang dibuat `percobaanMenitLalu` menit lalu. `batasMenit`: batas bayar
 * relatif dari sekarang (negatif = sudah lewat); null = pesanan lama tanpa batas bayar. Midtrans: transaksi pending,
 * cancel dan expire dijawab 403 (akun sandbox yang teramati).
 */
function keadaanAwal(o: { batasMenit: number | null; percobaanMenitLalu: number; pesanan?: Partial<Keadaan["pesanan"]>; bayar?: Partial<Keadaan["bayar"]> }) {
  const kini = Date.now();
  const dibuat = kini - o.percobaanMenitLalu * MENIT;
  db = {
    pesanan: { id: 1, kode: "ORD-1001", toko_id: 7, pembeli_id: 62, pembeli: "Pembeli Uji", metode: "BCA VA", lunas: 0, status: "Baru", total: 50_000, ongkir: 8_000, ...o.pesanan },
    bayar: {
      pesanan_id: 1,
      metode: "BCA VA",
      jumlah: 58_000,
      status: "menunggu",
      penyedia: "midtrans",
      referensi: idPercobaanBaru("ORD-1001", dibuat),
      kode_bayar: `https://app.sandbox.midtrans.com/snap/v4/redirection/${TOKEN}`,
      kedaluwarsa_pada: o.batasMenit === null ? null : detik(kini + o.batasMenit * MENIT),
      dibayar_pada: null,
      id_transaksi: null,
      jenis_bayar: null,
      percobaan: 1,
      disinkron_pada: detik(dibuat),
      perlu_refund: 0,
      ...o.bayar,
    },
    stok: 0,
  };
  jejak.length = 0;
  audit.length = 0;
  galatStok = [];
  mt = { status: "pending", galatStatus: null, cancel: () => AKSES_DITOLAK, expire: () => AKSES_DITOLAK };
}

const galatBayar = (status: number, pesan?: string) => (e: unknown) => e instanceof GalatPembayaran && e.status === status && (pesan === undefined || e.message === pesan);
const galatDb = (kode: string, pesan: string) => Object.assign(new Error(pesan), { code: kode });

// ---------- Pembatalan oleh pembeli atau toko ----------

test("batal, cancel dan expire ditolak 403: status dicek ulang, pesanan dibatalkan, lalu halaman Snap ditutup dan audit dicatat sekali", async () => {
  keadaanAwal({ batasMenit: 40, percobaanMenitLalu: 5 });
  await batalkanPesanan(1, "pembeli");
  assert.deepEqual(jejak, ["status", "cancel", "expire", "status", "commit:Dibatalkan", "tutup_halaman", "audit:pembatalan_midtrans_ditolak"]);
  assert.equal(db.pesanan.status, "Dibatalkan");
  assert.equal(db.bayar.status, "gagal");
  assert.equal(db.stok, 1);
  assert.equal(audit.length, 1);
  assert.match(audit[0].detail ?? "", new RegExp(`^${db.bayar.referensi} · dibatalkan pembeli: .*403`));
});

test("batal: uang masuk saat cancel dikirim (403): pembayaran menang (409), halaman tidak ditutup, tanpa audit pembatalan", async () => {
  keadaanAwal({ batasMenit: 40, percobaanMenitLalu: 5 });
  mt.cancel = () => {
    mt.status = "settlement";
    return AKSES_DITOLAK;
  };
  await assert.rejects(batalkanPesanan(1, "pembeli"), galatBayar(409, PESAN_BAYAR.sudahDibayarPembeli));
  assert.deepEqual(jejak, ["status", "cancel", "expire", "status", "audit:pembayaran_berhasil"]);
  assert.deepEqual({ pesanan: db.pesanan.status, lunas: db.pesanan.lunas, bayar: db.bayar.status, refund: db.bayar.perlu_refund, stok: db.stok }, { pesanan: "Baru", lunas: 1, bayar: "berhasil", refund: 0, stok: 0 });
});

test("tolak toko: cancel 412 karena baru saja lunas, expire 403: status dicek ulang dan penolakan ditolak (409)", async () => {
  keadaanAwal({ batasMenit: 40, percobaanMenitLalu: 5 });
  mt.cancel = () => {
    mt.status = "settlement";
    return TIDAK_BISA_DIUBAH;
  };
  await assert.rejects(batalkanPesanan(1, "toko"), galatBayar(409, PESAN_BAYAR.sudahDibayarToko));
  assert.deepEqual(jejak, ["status", "cancel", "expire", "status", "audit:pembayaran_berhasil"]);
  assert.equal(db.pesanan.status, "Baru");
  assert.equal(db.pesanan.lunas, 1);
});

test("batal: cancel ditolak 403 tetapi expire diizinkan: transaksi diakhiri lewat expire, tanpa cek ulang maupun audit", async () => {
  keadaanAwal({ batasMenit: 40, percobaanMenitLalu: 5 });
  mt.expire = () => {
    mt.status = "expire";
    return { http: 200, body: { status_code: "407", transaction_status: "expire" } };
  };
  await batalkanPesanan(1, "toko");
  assert.deepEqual(jejak, ["status", "cancel", "expire", "commit:Dibatalkan", "tutup_halaman"]);
  assert.equal(audit.length, 0);
});

test("batal: halaman Snap yang belum menerbitkan transaksi ditutup setelah pembatalan tersimpan", async () => {
  keadaanAwal({ batasMenit: 40, percobaanMenitLalu: 5 });
  mt.status = "tidak_ada";
  await batalkanPesanan(1, "pembeli");
  assert.deepEqual(jejak, ["status", "commit:Dibatalkan", "tutup_halaman"]);
  assert.equal(audit.length, 0);
});

test("batal: Midtrans bermasalah (500): 502, halaman tidak ditutup, pesanan tetap Baru", async () => {
  keadaanAwal({ batasMenit: 40, percobaanMenitLalu: 5 });
  mt.galatStatus = 500;
  await assert.rejects(batalkanPesanan(1, "pembeli"), galatBayar(502, PESAN_BAYAR.gagalBatalMidtrans));
  assert.deepEqual(jejak, ["status"]);
  assert.equal(db.pesanan.status, "Baru");
  assert.equal(db.bayar.status, "menunggu");
});

test("batal: transaksi database gagal: halaman Snap tidak ditutup dan audit tidak dicatat (sesinya tetap bisa dipakai ulang)", async () => {
  keadaanAwal({ batasMenit: 40, percobaanMenitLalu: 5 });
  galatStok = [galatDb("ER_LOCK_WAIT_TIMEOUT", "Lock wait timeout exceeded; try restarting transaction")];
  await assert.rejects(batalkanPesanan(1, "pembeli"), (e: unknown) => (e as { code?: string }).code === "ER_LOCK_WAIT_TIMEOUT");
  assert.deepEqual(jejak, ["status", "cancel", "expire", "status"]);
  assert.deepEqual({ pesanan: db.pesanan.status, bayar: db.bayar.status, stok: db.stok }, { pesanan: "Baru", bayar: "menunggu", stok: 0 });
});

test("batal: deadlock saat stok dikembalikan diulang, lalu halaman ditutup", async () => {
  keadaanAwal({ batasMenit: 40, percobaanMenitLalu: 5 });
  mt.status = "tidak_ada";
  galatStok = [galatDb("ER_LOCK_DEADLOCK", "Deadlock found when trying to get lock; try restarting transaction")];
  await batalkanPesanan(1, "pembeli");
  assert.deepEqual(jejak, ["status", "commit:Dibatalkan", "tutup_halaman"]);
  assert.equal(db.stok, 1);
});

test("batal bersamaan oleh pembeli dan toko (403): satu berhasil, satu 409; halaman ditutup dan audit dicatat sekali", async () => {
  keadaanAwal({ batasMenit: 40, percobaanMenitLalu: 5 });
  const hasil = await Promise.allSettled([batalkanPesanan(1, "pembeli"), batalkanPesanan(1, "toko")]);
  const berhasil = hasil.findIndex((h) => h.status === "fulfilled");
  assert.notEqual(berhasil, -1);
  const gagal = hasil[1 - berhasil];
  assert.equal(gagal.status, "rejected");
  assert.ok(galatBayar(409, PESAN_BAYAR.sudahDibatalkan)((gagal as PromiseRejectedResult).reason));
  assert.equal(jejak.filter((j) => j === "tutup_halaman").length, 1);
  const ditolak = audit.filter((a) => a.aksi === "pembatalan_midtrans_ditolak");
  assert.equal(ditolak.length, 1);
  assert.match(ditolak[0].detail ?? "", berhasil === 0 ? /dibatalkan pembeli/ : /dibatalkan toko/);
  assert.equal(db.stok, 1);
});

// ---------- Batas bayar ----------

test("lewat batas, expire ditolak 403: status dicek ulang; uang yang baru masuk menang (pesanan tetap Baru, lunas)", async () => {
  keadaanAwal({ batasMenit: -0.02, percobaanMenitLalu: 59 });
  mt.expire = () => {
    mt.status = "settlement";
    return AKSES_DITOLAK;
  };
  assert.equal(await kedaluwarsakanJikaLewat(1), false);
  assert.deepEqual(jejak, ["status", "expire", "status", "audit:pembayaran_berhasil"]);
  assert.deepEqual({ pesanan: db.pesanan.status, lunas: db.pesanan.lunas, bayar: db.bayar.status }, { pesanan: "Baru", lunas: 1, bayar: "berhasil" });
});

test("lewat batas, expire ditolak 403 dan transaksi masih pending: pesanan tetap dibatalkan (kedaluwarsa)", async () => {
  keadaanAwal({ batasMenit: -0.02, percobaanMenitLalu: 59 });
  assert.equal(await kedaluwarsakanJikaLewat(1), true);
  assert.deepEqual(jejak, ["status", "expire", "status", "commit:Dibatalkan", "audit:pesanan_kedaluwarsa"]);
  assert.deepEqual({ pesanan: db.pesanan.status, bayar: db.bayar.status, stok: db.stok }, { pesanan: "Dibatalkan", bayar: "kedaluwarsa", stok: 1 });
});

// ---------- Penyapu: cek ulang setelah batal ----------

test("penyapu: pesanan lama tanpa batas bayar yang dibatalkan dicek ulang sampai 30 menit setelah expiry Snap percobaannya", async () => {
  // Sesi dibuat 20 menit lalu (expiry Snap 60 menit), dibatalkan, lalu VA-nya tetap dibayar
  keadaanAwal({ batasMenit: null, percobaanMenitLalu: 20, pesanan: { status: "Dibatalkan" }, bayar: { status: "gagal", disinkron_pada: detik(Date.now() - 3 * MENIT) } });
  mt.status = "settlement";
  assert.deepEqual(await sapuPembayaran(), { disinkron: 0, dicekUlang: 1, dibatalkan: 0, galat: 0 });
  assert.deepEqual(jejak, ["status", "audit:pembayaran_setelah_batal"]);
  assert.deepEqual({ pesanan: db.pesanan.status, lunas: db.pesanan.lunas, bayar: db.bayar.status, refund: db.bayar.perlu_refund }, { pesanan: "Dibatalkan", lunas: 1, bayar: "berhasil", refund: 1 });

  // Expiry Snap (60 menit) sudah lewat lebih dari 30 menit: tidak dicek lagi
  keadaanAwal({ batasMenit: null, percobaanMenitLalu: 95, pesanan: { status: "Dibatalkan" }, bayar: { status: "gagal", disinkron_pada: detik(Date.now() - 40 * MENIT) } });
  mt.status = "settlement";
  assert.deepEqual(await sapuPembayaran(), { disinkron: 0, dicekUlang: 0, dibatalkan: 0, galat: 0 });
  assert.deepEqual(jejak, []);

  // Sesi lama ber-order_id kode pesanan: expiry-nya tidak bisa dihitung, dilewati
  keadaanAwal({ batasMenit: null, percobaanMenitLalu: 20, pesanan: { status: "Dibatalkan" }, bayar: { status: "gagal", referensi: "ORD-1001", disinkron_pada: detik(Date.now() - 3 * MENIT) } });
  assert.deepEqual(await sapuPembayaran(), { disinkron: 0, dicekUlang: 0, dibatalkan: 0, galat: 0 });
  assert.deepEqual(jejak, []);
});

test("penyapu: pesanan dengan batas bayar yang dibatalkan dicek ulang sampai 30 menit setelah batasnya", async () => {
  keadaanAwal({ batasMenit: -20, percobaanMenitLalu: 70, pesanan: { status: "Dibatalkan" }, bayar: { status: "kedaluwarsa", disinkron_pada: detik(Date.now() - 3 * MENIT) } });
  mt.status = "settlement";
  assert.deepEqual(await sapuPembayaran(), { disinkron: 0, dicekUlang: 1, dibatalkan: 0, galat: 0 });
  assert.equal(db.bayar.perlu_refund, 1);

  keadaanAwal({ batasMenit: -31, percobaanMenitLalu: 81, pesanan: { status: "Dibatalkan" }, bayar: { status: "kedaluwarsa", disinkron_pada: detik(Date.now() - 3 * MENIT) } });
  assert.deepEqual(await sapuPembayaran(), { disinkron: 0, dicekUlang: 0, dibatalkan: 0, galat: 0 });
});

// ---------- Mulai bayar: sesi pesanan lama diganti ----------

test("bayar lagi pesanan lama tanpa batas bayar: percobaan lama diakhiri sebisanya (403), status dicek ulang, halamannya ditutup, lalu sesi baru dibuat", async () => {
  // Sesi 59 menit lalu dengan expiry Snap 60 menit: tinggal 1 menit, jadi diganti; baru saja disinkronkan (tanpa sinkron awal)
  keadaanAwal({ batasMenit: null, percobaanMenitLalu: 59, bayar: { disinkron_pada: detik(Date.now()) } });
  const refLama = db.bayar.referensi;
  const sesi = await mulaiPembayaran("ORD-1001", 62, null);
  assert.deepEqual(jejak, ["status", "cancel", "expire", "status", "tutup_halaman", "buat_sesi", "simpan_sesi"]);
  assert.equal(sesi.baru, true);
  assert.equal(sesi.redirectUrl, `https://app.sandbox.midtrans.com/snap/v4/redirection/${TOKEN_BARU}`);
  assert.notEqual(db.bayar.referensi, refLama);
  assert.equal(db.bayar.kode_bayar, sesi.redirectUrl);
});

test("bayar lagi pesanan lama: percobaan lama ternyata dibayar saat cancel dikirim (403): 409 sudah dibayar, tanpa sesi baru", async () => {
  keadaanAwal({ batasMenit: null, percobaanMenitLalu: 59, bayar: { disinkron_pada: detik(Date.now()) } });
  mt.cancel = () => {
    mt.status = "settlement";
    return AKSES_DITOLAK;
  };
  await assert.rejects(mulaiPembayaran("ORD-1001", 62, null), galatBayar(409, PESAN_BAYAR.sudahDibayar));
  assert.deepEqual(jejak, ["status", "cancel", "expire", "status", "audit:pembayaran_berhasil"]);
  assert.deepEqual({ pesanan: db.pesanan.status, lunas: db.pesanan.lunas, bayar: db.bayar.status }, { pesanan: "Baru", lunas: 1, bayar: "berhasil" });
});
