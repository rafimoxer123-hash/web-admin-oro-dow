import { perubahanPersen, skala } from "@/lib/chart";
import type { KategoriBayar, LaporanKeuangan, Transaksi } from "@/types";

/** Bentuk respons GET /api/reports/finance dari backend. */
export interface LaporanKeuanganApi {
  tahun: number;
  bulan: number;
  jumlahHari: number;
  pendapatan: number;
  pengeluaran: number;
  pendapatanBulanLalu: number;
  pengeluaranBulanLalu: number;
  pesananSelesai: number;
  trenPendapatan: number[];
  trenPengeluaran: number[];
  rincianPengeluaran: { nama: string; jumlah: number }[];
  perKategoriBayar: { kategori: string; jumlah: number }[];
  totalTransaksi: number;
  transaksi: { id: string; waktu: string; ket: string; kategori: string; metode: string; jumlah: number }[];
}

const NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const SINGKAT = NAMA_BULAN.map((b) => b.slice(0, 3));
const WARNA_PENGELUARAN: Record<string, string> = { "Bahan baku": "bg-forest-900", Operasional: "bg-gold-500", "Sewa lapak": "bg-forest-700/50" };

const perubahan = perubahanPersen;
const persenDari = (bagian: number, total: number) => (total > 0 ? Math.round((bagian / total) * 1000) / 10 : 0);

const waktuTransaksi = (iso: string) => {
  const d = new Date(iso);
  const bagian = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const ambil = (t: string) => bagian.find((p) => p.type === t)?.value ?? "";
  return `${ambil("day")} ${ambil("month")} · ${ambil("hour")}.${ambil("minute")}`;
};

export function toLaporanKeuangan(a: LaporanKeuanganApi): LaporanKeuangan {
  const bulanLalu = a.bulan === 1 ? 12 : a.bulan - 1;
  const laba = a.pendapatan - a.pengeluaran;
  const labaLalu = a.pendapatanBulanLalu - a.pengeluaranBulanLalu;
  const margin = persenDari(laba, a.pendapatan);
  const marginLalu = persenDari(labaLalu, a.pendapatanBulanLalu);

  const batas = a.jumlahHari;
  const sing = SINGKAT[a.bulan - 1];
  const x = ["1–5", "6–10", "11–15", "16–20", "21–25", `26–${batas}`].map((r) => `${r} ${sing}`);
  const { max, sumbuY } = skala(Math.max(...a.trenPendapatan, ...a.trenPengeluaran, 0));

  return {
    namaBulan: `${NAMA_BULAN[a.bulan - 1]} ${a.tahun}`,
    namaBulanLalu: NAMA_BULAN[bulanLalu - 1],
    ringkasan: {
      periode: `1–${batas} ${NAMA_BULAN[a.bulan - 1]} ${a.tahun}`,
      pendapatan: a.pendapatan,
      deltaPendapatan: perubahan(a.pendapatan, a.pendapatanBulanLalu),
      pengeluaran: a.pengeluaran,
      persenPengeluaran: persenDari(a.pengeluaran, a.pendapatan),
      laba,
      deltaLaba: labaLalu > 0 ? perubahan(laba, labaLalu) : null,
      margin,
      deltaMargin: a.pendapatanBulanLalu > 0 ? Math.round((margin - marginLalu) * 10) / 10 : null,
    },
    tren: { x, sumbuY, max, pendapatan: a.trenPendapatan, pengeluaran: a.trenPengeluaran },
    rincianPengeluaran: a.rincianPengeluaran.map((r) => ({ ...r, persen: persenDari(r.jumlah, a.pengeluaran), warna: WARNA_PENGELUARAN[r.nama] ?? "bg-forest-900" })),
    perKategori: a.perKategoriBayar.map((p) => ({ kategori: p.kategori as KategoriBayar, jumlah: p.jumlah })),
    transaksi: a.transaksi.map<Transaksi>((t) => ({ ...t, waktu: waktuTransaksi(t.waktu) })),
    totalTransaksi: a.totalTransaksi,
    pesananSelesai: a.pesananSelesai,
  };
}
