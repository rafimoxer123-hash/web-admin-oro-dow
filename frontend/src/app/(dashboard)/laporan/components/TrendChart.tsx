import { MoreHorizontal } from "lucide-react";
import { AreaChart } from "@/components/charts/AreaChart";
import { Card } from "@/components/ui";
import type { DataTren } from "@/types";

export function TrendChart({ tren, namaBulan, pesananSelesai }: { tren: DataTren; namaBulan: string; pesananSelesai: number }) {
  return (
    <Card className="p-6">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-lg font-semibold text-forest-950">Tren pendapatan & pengeluaran</h2>
          <p className="mt-1 text-xs text-muted">{namaBulan} · ringkasan per 5 hari</p>
        </div>
        <MoreHorizontal size={18} className="text-muted" />
      </div>
      <div className="mt-4 flex gap-5 text-xs text-muted">
        <span className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-forest-900" /> Pendapatan
        </span>
        <span className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-gold-500" /> Pengeluaran
        </span>
      </div>
      <div className="mt-3">
        <AreaChart
          series={[
            { data: tren.pendapatan, color: "#1c3b2d", fill: true },
            { data: tren.pengeluaran, color: "#d9a928", fill: true },
          ]}
          xLabels={tren.x}
          yLabels={tren.sumbuY}
          max={tren.max}
          ariaLabel={`Grafik tren pendapatan dan pengeluaran ${namaBulan}`}
        />
      </div>
      <p className="mt-3 text-xs text-muted">{pesananSelesai} pesanan selesai bulan ini</p>
    </Card>
  );
}
