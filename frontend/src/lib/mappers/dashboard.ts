import { perubahanPersen, skala } from "@/lib/chart";
import type { DataPenjualan, PeriodePenjualan, ProdukFavorit, RingkasanDashboard } from "@/types";

/** Bentuk respons GET /api/reports/dashboard dari backend. */
export interface DashboardApi {
  hari: string;
  ringkasan: { totalPesanan: number; totalPesananKemarin: number; pesananSelesai: number; pendapatan: number; pendapatanKemarin: number; produkAktif: number };
  harian: { nilai: number[]; total: number; totalKemarin: number };
  mingguan: { tanggal: string[]; nilai: number[]; total: number; totalSebelumnya: number };
  bulanan: { tahun: number; bulan: number; jumlahHari: number; nilai: number[]; total: number; totalBulanLalu: number };
  favorit: ProdukFavorit[];
}

export interface Dashboard {
  /** mis. "Rabu, 7 Oktober 2026" */
  tanggalLabel: string;
  ringkasan: RingkasanDashboard;
  penjualan: Record<PeriodePenjualan, DataPenjualan>;
  favorit: ProdukFavorit[];
  /** mis. "1–7 Oktober 2026" */
  rentangFavorit: string;
}

const NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const NAMA_HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const NAMA_HARI_PANJANG = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

/** "2026-10-07" → Date lokal (tanpa pergeseran zona waktu). */
const tgl = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const koma = (n: number) => Math.abs(n).toFixed(1).replace(".", ",");

function banding(sekarang: number, sebelumnya: number, pembanding: string): Pick<DataPenjualan, "delta" | "arah"> {
  const p = perubahanPersen(sekarang, sebelumnya);
  if (p === null) return { delta: `Belum ada data ${pembanding}`, arah: null };
  return { delta: `${koma(p)}% dari ${pembanding}`, arah: p >= 0 ? "naik" : "turun" };
}

export function toDashboard(a: DashboardApi): Dashboard {
  const hari = tgl(a.hari);
  const r = a.ringkasan;
  const namaBulan = NAMA_BULAN[a.bulanan.bulan - 1];
  const awalMinggu = tgl(a.mingguan.tanggal[0]);

  const harian = skala(Math.max(...a.harian.nilai, 0));
  const mingguan = skala(Math.max(...a.mingguan.nilai, 0));
  const bulanan = skala(Math.max(...a.bulanan.nilai, 0));

  return {
    tanggalLabel: `${NAMA_HARI_PANJANG[hari.getDay()]}, ${hari.getDate()} ${NAMA_BULAN[hari.getMonth()]} ${hari.getFullYear()}`,
    ringkasan: {
      totalPesanan: r.totalPesanan,
      deltaPesanan: perubahanPersen(r.totalPesanan, r.totalPesananKemarin),
      totalPendapatan: r.pendapatan,
      deltaPendapatan: perubahanPersen(r.pendapatan, r.pendapatanKemarin),
      pesananSelesai: r.pesananSelesai,
      persenSelesai: r.totalPesanan > 0 ? Math.round((r.pesananSelesai / r.totalPesanan) * 1000) / 10 : 0,
      produkAktif: r.produkAktif,
    },
    penjualan: {
      Harian: {
        label: `${hari.getDate()} ${NAMA_BULAN[hari.getMonth()]} ${hari.getFullYear()}`,
        total: a.harian.total,
        ...banding(a.harian.total, a.harian.totalKemarin, "kemarin"),
        sumbuY: harian.sumbuY,
        max: harian.max,
        x: ["06", "08", "10", "12", "14", "16", "18", "20"],
        nilai: a.harian.nilai,
      },
      Mingguan: {
        label: `${awalMinggu.getDate()}${awalMinggu.getMonth() === hari.getMonth() ? "" : ` ${NAMA_BULAN[awalMinggu.getMonth()]}`}–${hari.getDate()} ${NAMA_BULAN[hari.getMonth()]} ${hari.getFullYear()}`,
        total: a.mingguan.total,
        ...banding(a.mingguan.total, a.mingguan.totalSebelumnya, "minggu lalu"),
        sumbuY: mingguan.sumbuY,
        max: mingguan.max,
        x: a.mingguan.tanggal.map((t) => `${NAMA_HARI[tgl(t).getDay()]}, ${tgl(t).getDate()}`),
        nilai: a.mingguan.nilai,
      },
      Bulanan: {
        label: `${namaBulan} ${a.bulanan.tahun}`,
        total: a.bulanan.total,
        ...banding(a.bulanan.total, a.bulanan.totalBulanLalu, "bulan lalu"),
        sumbuY: bulanan.sumbuY,
        max: bulanan.max,
        x: ["1–5", "6–10", "11–15", "16–20", "21–25", `26–${a.bulanan.jumlahHari}`],
        nilai: a.bulanan.nilai,
      },
    },
    favorit: a.favorit,
    rentangFavorit: `${awalMinggu.getDate()}${awalMinggu.getMonth() === hari.getMonth() ? "" : ` ${NAMA_BULAN[awalMinggu.getMonth()]}`}–${hari.getDate()} ${NAMA_BULAN[hari.getMonth()]} ${hari.getFullYear()}`,
  };
}
