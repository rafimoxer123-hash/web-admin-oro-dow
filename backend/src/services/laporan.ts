import { LaporanModel } from "../models/laporanModel";
import { awalBulan } from "../utils/tanggal";

/** Bulan yang dilaporkan: ?bulan=YYYY-MM, atau bulan terakhir yang punya catatan (bukan bulan kosong). Null bila format salah. */
export async function tentukanBulan(tokoId: number, param: unknown): Promise<{ tahun: number; bulan: number } | null> {
  if (param !== undefined) {
    const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(param));
    return m ? { tahun: Number(m[1]), bulan: Number(m[2]) } : null;
  }
  const { pesanan, pengeluaran } = await LaporanModel.aktivitasTerakhir(tokoId);
  const tanggal = [pesanan, pengeluaran].filter((d): d is Date => d !== null);
  const dipakai = tanggal.length ? new Date(Math.max(...tanggal.map((d) => d.getTime()))) : new Date();
  return { tahun: dipakai.getFullYear(), bulan: dipakai.getMonth() + 1 };
}

/** Pendapatan dan pengeluaran satu bulan, beserta batas rentang waktunya. */
export async function totalBulan(tokoId: number, tahun: number, bulan: number) {
  const dari = awalBulan(tahun, bulan);
  const sampai = bulan === 12 ? awalBulan(tahun + 1, 1) : awalBulan(tahun, bulan + 1);
  const [pendapatan, pengeluaran] = await Promise.all([LaporanModel.totalPendapatan(tokoId, dari, sampai), LaporanModel.totalPengeluaran(tokoId, dari, sampai)]);
  return { dari, sampai, pendapatan, pengeluaran };
}
