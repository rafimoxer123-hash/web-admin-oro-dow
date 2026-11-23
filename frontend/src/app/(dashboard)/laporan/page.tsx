import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PageHeader } from "@/components/ui";
import { reportService } from "@/services/reportService";
import { insightService } from "@/services/insightService";
import { storeService } from "@/services/storeService";
import { ExpenseBreakdown } from "./components/ExpenseBreakdown";
import { FinanceStats } from "./components/FinanceStats";
import { InsightCard } from "./components/InsightCard";
import { PaymentCategoryCards } from "./components/PaymentCategoryCards";
import { ReportToolbar } from "./components/ReportToolbar";
import { TransactionTable } from "./components/TransactionTable";
import { TrendChart } from "./components/TrendChart";

export const metadata = { title: "Laporan Keuangan · Pasar Oro-Oro Dowo" };

async function LaporanPageIsi() {
  const [toko, laporan, insight] = await Promise.all([storeService.getProfile(), reportService.getFinanceReport(), insightService.getLatest()]);
  const { ringkasan } = laporan;

  return (
    <div className="mx-auto max-w-[1160px]">
      <PageHeader title="Laporan Keuangan" subtitle={`Pantau arus kas dan kesehatan usaha ${toko.nama}.`} />
      <ReportToolbar periode={ringkasan.periode} />
      <FinanceStats ringkasan={ringkasan} namaBulanLalu={laporan.namaBulanLalu} />
      <InsightCard initial={insight} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <TrendChart tren={laporan.tren} namaBulan={laporan.namaBulan} pesananSelesai={laporan.pesananSelesai} />
        <ExpenseBreakdown items={laporan.rincianPengeluaran} total={ringkasan.pengeluaran} />
      </div>

      <PaymentCategoryCards items={laporan.perKategori} total={ringkasan.pendapatan} namaBulan={laporan.namaBulan} />
      <TransactionTable transactions={laporan.transaksi} total={laporan.totalTransaksi} perKategori={laporan.perKategori} />
    </div>
  );
}

// Data diambil dari backend (dinamis), jadi harus berada di dalam batas Suspense.
export default function LaporanPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LaporanPageIsi />
    </Suspense>
  );
}
