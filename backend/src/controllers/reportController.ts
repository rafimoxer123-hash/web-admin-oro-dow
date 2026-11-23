import type { Request, Response } from "express";
import { urlFotoPublik } from "../config";
import { LaporanModel } from "../models/laporanModel";
import { ProdukModel } from "../models/produkModel";
import { tentukanBulan, totalBulan } from "../services/laporan";
import { KATEGORI_PENGELUARAN, kategoriBayar, type DashboardDto, type LaporanKeuanganDto, type TransaksiDto } from "../types";
import { awalBulan, awalHari, kunci, tambahHari } from "../utils/tanggal";
import { fail, galatServer, tokoDari } from "./helpers";

const BATAS_TRANSAKSI = 20;

/** Nomor kelompok 5 harian (0–5): tanggal 26 sampai akhir bulan masuk kelompok terakhir. */
const kelompok = (d: Date) => Math.min(Math.floor((d.getDate() - 1) / 5), 5);

// GET /api/reports/finance?bulan=2026-10
export async function keuangan(req: Request, res: Response) {
  const tokoId = tokoDari(req);
  try {
    const periode = await tentukanBulan(tokoId, req.query.bulan);
    if (!periode) return res.status(400).json(fail("Format bulan harus YYYY-MM."));
    const { tahun, bulan } = periode;

    const ini = await totalBulan(tokoId, tahun, bulan);
    const lalu = await totalBulan(tokoId, bulan === 1 ? tahun - 1 : tahun, bulan === 1 ? 12 : bulan - 1);

    const [masuk, keluar] = await Promise.all([LaporanModel.pesananSelesai(tokoId, ini.dari, ini.sampai), LaporanModel.pengeluaran(tokoId, ini.dari, ini.sampai)]);

    // Ringkasan per 5 hari
    const trenPendapatan = Array<number>(6).fill(0);
    const trenPengeluaran = Array<number>(6).fill(0);
    for (const r of masuk) trenPendapatan[kelompok(r.dibuat_pada)] += r.total;
    for (const r of keluar) trenPengeluaran[kelompok(r.tanggal)] += r.jumlah;

    const rincianPengeluaran = KATEGORI_PENGELUARAN.map((nama) => ({ nama, jumlah: keluar.filter((r) => r.kategori === nama).reduce((s, r) => s + r.jumlah, 0) }));

    const perKategoriBayar = { "E-Wallet / Instant": 0, "Transfer Bank (Virtual Account)": 0, "Tunai (COD)": 0 };
    for (const r of masuk) perKategoriBayar[kategoriBayar(r.metode)] += r.total;

    const transaksi: TransaksiDto[] = [
      ...masuk.map((r) => ({ id: `#${r.kode}`, waktu: r.dibuat_pada.toISOString(), ket: `Penjualan #${r.kode}`, kategori: "Pendapatan", metode: r.metode, jumlah: r.total })),
      ...keluar.map((r) => ({ id: `#EXP-${String(r.id).padStart(4, "0")}`, waktu: r.tanggal.toISOString(), ket: r.keterangan, kategori: r.kategori, metode: r.metode, jumlah: -r.jumlah })),
    ].sort((a, b) => b.waktu.localeCompare(a.waktu));

    const data: LaporanKeuanganDto = {
      tahun,
      bulan,
      jumlahHari: new Date(tahun, bulan, 0).getDate(),
      pendapatan: ini.pendapatan,
      pengeluaran: ini.pengeluaran,
      pendapatanBulanLalu: lalu.pendapatan,
      pengeluaranBulanLalu: lalu.pengeluaran,
      pesananSelesai: masuk.length,
      trenPendapatan,
      trenPengeluaran,
      rincianPengeluaran,
      perKategoriBayar: Object.entries(perKategoriBayar).map(([kategori, jumlah]) => ({ kategori, jumlah })),
      totalTransaksi: transaksi.length,
      transaksi: transaksi.slice(0, BATAS_TRANSAKSI),
    };
    res.json({ status: "success", data });
  } catch (error) {
    galatServer(res, error);
  }
}

// GET /api/reports/dashboard  → bahan halaman Ringkasan
export async function dashboard(req: Request, res: Response) {
  const tokoId = tokoDari(req);
  try {
    // "Hari ini" = hari terakhir yang punya pesanan, atau hari ini bila belum ada
    const acuan = (await LaporanModel.pesananTerakhir(tokoId)) ?? new Date();
    const hari = new Date(acuan.getFullYear(), acuan.getMonth(), acuan.getDate());
    const kemarin = tambahHari(hari, -1);
    const awalBln = new Date(hari.getFullYear(), hari.getMonth(), 1);
    const awalBlnLalu = new Date(hari.getFullYear(), hari.getMonth() - 1, 1);
    const mulai = new Date(Math.min(awalBln.getTime(), tambahHari(hari, -13).getTime()));
    const besok = awalHari(tambahHari(hari, 1));

    const rows = await LaporanModel.pesananDalamRentang(tokoId, awalHari(mulai), besok);
    const selesai = rows.filter((r) => r.status === "Selesai");
    const jumlah = (list: typeof rows) => list.reduce((s, r) => s + r.total, 0);
    const pada = (list: typeof rows, d: Date) => list.filter((r) => kunci(r.dibuat_pada) === kunci(d));

    const jam = Array<number>(8).fill(0);
    for (const r of pada(selesai, hari)) jam[Math.min(Math.max(Math.floor((r.dibuat_pada.getHours() - 6) / 2), 0), 7)] += r.total;

    const tanggal = Array.from({ length: 7 }, (_, i) => tambahHari(hari, i - 6));
    const nilaiMinggu = tanggal.map((d) => jumlah(pada(selesai, d)));
    const sebelumnya = Array.from({ length: 7 }, (_, i) => jumlah(pada(selesai, tambahHari(hari, i - 13)))).reduce((a, b) => a + b, 0);

    const bulanIni = selesai.filter((r) => r.dibuat_pada >= awalBln);
    const nilaiBulan = Array<number>(6).fill(0);
    for (const r of bulanIni) nilaiBulan[kelompok(r.dibuat_pada)] += r.total;

    const [totalBulanLalu, produkAktif, favorit] = await Promise.all([
      LaporanModel.totalPendapatan(tokoId, awalHari(awalBlnLalu), awalHari(awalBln)),
      ProdukModel.jumlahAktif(tokoId),
      LaporanModel.favorit(tokoId, awalHari(tambahHari(hari, -6)), besok, 3),
    ]);

    const hariIni = pada(rows, hari);
    const data: DashboardDto = {
      hari: kunci(hari),
      ringkasan: {
        totalPesanan: hariIni.length,
        totalPesananKemarin: pada(rows, kemarin).length,
        pesananSelesai: hariIni.filter((r) => r.status === "Selesai").length,
        pendapatan: jumlah(pada(selesai, hari)),
        pendapatanKemarin: jumlah(pada(selesai, kemarin)),
        produkAktif,
      },
      harian: { nilai: jam, total: jumlah(pada(selesai, hari)), totalKemarin: jumlah(pada(selesai, kemarin)) },
      mingguan: { tanggal: tanggal.map(kunci), nilai: nilaiMinggu, total: nilaiMinggu.reduce((a, b) => a + b, 0), totalSebelumnya: sebelumnya },
      bulanan: { tahun: hari.getFullYear(), bulan: hari.getMonth() + 1, jumlahHari: new Date(hari.getFullYear(), hari.getMonth() + 1, 0).getDate(), nilai: nilaiBulan, total: jumlah(bulanIni), totalBulanLalu },
      favorit: favorit.map((f) => ({ nama: f.nama, porsi: f.porsi, total: f.total, foto: urlFotoPublik(f.foto) })),
    };
    res.json({ status: "success", data });
  } catch (error) {
    galatServer(res, error);
  }
}
