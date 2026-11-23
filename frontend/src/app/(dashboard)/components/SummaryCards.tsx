import { CircleCheck, ShoppingBag, UtensilsCrossed, Wallet } from "lucide-react";
import { StatCard } from "@/components/ui";
import { persen, rupiah } from "@/lib/format";
import type { RingkasanDashboard } from "@/types";

/** "↑ 12% dibanding kemarin" / "↓ 3% …"; tanpa pembanding bila kemarin tidak ada data. */
function banding(n: number | null) {
  if (n === null) return "Belum ada data kemarin";
  return `${n >= 0 ? "↑" : "↓"} ${Math.abs(n).toFixed(1).replace(".", ",")}% dibanding kemarin`;
}

export function SummaryCards({ ringkasan: r }: { ringkasan: RingkasanDashboard }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard label="Total Pesanan" value={String(r.totalPesanan)} note={banding(r.deltaPesanan)} icon={ShoppingBag} />
      <StatCard label="Total Pendapatan" value={rupiah(r.totalPendapatan)} note={banding(r.deltaPendapatan)} icon={Wallet} tone="gold" />
      <StatCard label="Pesanan Selesai" value={String(r.pesananSelesai)} note={`${persen(r.persenSelesai)} dari seluruh pesanan`} icon={CircleCheck} />
      <StatCard label="Produk Aktif" value={String(r.produkAktif)} note="item tersedia di etalase" icon={UtensilsCrossed} />
    </div>
  );
}
