import { ArrowDownLeft, ArrowUpRight, LineChart, Wallet } from "lucide-react";
import { StatCard } from "@/components/ui";
import { persen, rupiah } from "@/lib/format";
import type { RingkasanKeuangan } from "@/types";

/** "↑ 12,4% dari Agustus" / "↓ 3,0% dari Agustus"; tanpa pembanding bila bulan lalu belum punya data. */
function perubahan(n: number | null, bulanLalu: string, satuan = "%") {
  if (n === null) return `Belum ada data ${bulanLalu}`;
  const angka = Math.abs(n).toFixed(1).replace(".", ",");
  return `${n >= 0 ? "↑" : "↓"} ${angka}${satuan === "%" ? "%" : " poin"} dari ${bulanLalu}`;
}

export function FinanceStats({ ringkasan: r, namaBulanLalu }: { ringkasan: RingkasanKeuangan; namaBulanLalu: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard label="Total Pendapatan" value={rupiah(r.pendapatan)} note={perubahan(r.deltaPendapatan, namaBulanLalu)} icon={ArrowDownLeft} />
      <StatCard label="Total Pengeluaran" value={rupiah(r.pengeluaran)} note={`${persen(r.persenPengeluaran)} dari pendapatan`} icon={ArrowUpRight} tone="gold" noteClassName="text-muted" />
      <StatCard label="Laba Bersih" value={rupiah(r.laba)} note={perubahan(r.deltaLaba, namaBulanLalu)} icon={Wallet} />
      <StatCard label="Margin Laba" value={persen(r.margin)} note={perubahan(r.deltaMargin, namaBulanLalu, "poin")} icon={LineChart} tone="gold" />
    </div>
  );
}
