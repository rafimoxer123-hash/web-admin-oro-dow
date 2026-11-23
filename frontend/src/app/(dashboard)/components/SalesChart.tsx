"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { AreaChart } from "@/components/charts/AreaChart";
import { Card } from "@/components/ui";
import { cx } from "@/lib/cn";
import { rupiah } from "@/lib/format";
import type { DataPenjualan, PeriodePenjualan } from "@/types";

const periods: PeriodePenjualan[] = ["Harian", "Mingguan", "Bulanan"];

export function SalesChart({ data }: { data: Record<PeriodePenjualan, DataPenjualan> }) {
  const [p, setP] = useState<PeriodePenjualan>("Mingguan");
  const d = data[p];

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-forest-950">Penjualan {p.toLowerCase()}</h2>
          <p className="mt-1 text-xs text-muted">{d.label}</p>
        </div>
        <div role="tablist" className="flex rounded-lg bg-page p-1 text-xs">
          {periods.map((k) => (
            <button key={k} role="tab" aria-selected={k === p} onClick={() => setP(k)} className={cx("rounded-md px-3 py-1.5 transition", k === p ? "bg-white font-semibold text-forest-950 shadow-sm" : "text-muted hover:text-forest-950")}>
              {k}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-5 flex items-baseline gap-3">
        <span className="text-[28px] font-bold tracking-tight text-forest-950">{rupiah(d.total)}</span>
        <span className={cx("flex items-center gap-1 text-xs font-medium", d.arah === "turun" ? "text-danger" : d.arah === "naik" ? "text-forest-700" : "text-muted")}>
          {d.arah === "naik" && <ArrowUp size={12} />}
          {d.arah === "turun" && <ArrowDown size={12} />} {d.delta}
        </span>
      </p>
      <div className="mt-4">
        <AreaChart series={[{ data: d.nilai, color: "#1c3b2d", fill: true }]} xLabels={d.x} yLabels={d.sumbuY} max={d.max} ariaLabel={`Grafik penjualan ${p.toLowerCase()}`} />
      </div>
    </Card>
  );
}
