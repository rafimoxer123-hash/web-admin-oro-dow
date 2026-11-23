import { Card } from "@/components/ui";
import { cx } from "@/lib/cn";
import { persen, rupiah } from "@/lib/format";
import type { RincianPengeluaran } from "@/types";

export function ExpenseBreakdown({ items, total }: { items: RincianPengeluaran[]; total: number }) {
  return (
    <Card className="p-6">
      <h2 className="text-lg font-semibold text-forest-950">Rincian pengeluaran</h2>
      <p className="mt-5 text-[26px] font-bold tracking-tight text-forest-950">{rupiah(total)}</p>
      <ul className="mt-5 space-y-5">
        {items.map((r) => (
          <li key={r.nama}>
            <div className="flex justify-between text-sm">
              <span>{r.nama}</span>
              <span className="font-semibold">{rupiah(r.jumlah)}</span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-line/70">
              <div className={cx("h-full rounded-full", r.warna)} style={{ width: `${r.persen}%` }} />
            </div>
            <p className="mt-1.5 text-[11px] text-muted">{persen(r.persen)} dari pengeluaran</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
