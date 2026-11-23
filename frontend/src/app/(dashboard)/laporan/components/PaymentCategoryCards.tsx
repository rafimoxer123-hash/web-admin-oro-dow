import { Card } from "@/components/ui";
import { KategoriIcon } from "@/components/payment/KategoriIcon";
import { persen, rupiah } from "@/lib/format";
import { metodeBayar } from "@/lib/paymentMethods";
import type { PendapatanKategori } from "@/types";

export function PaymentCategoryCards({ items, total, namaBulan }: { items: PendapatanKategori[]; total: number; namaBulan: string }) {
  return (
    <Card className="mt-6 p-6">
      <h2 className="text-lg font-semibold text-forest-950">Pendapatan per metode pembayaran</h2>
      <p className="mt-1 text-xs text-muted">{namaBulan} · dikelompokkan berdasarkan kategori pembayaran pelanggan</p>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {items.map(({ kategori, jumlah }) => {
          const grup = metodeBayar.find((g) => g.kategori === kategori);
          const bagian = total > 0 ? (jumlah / total) * 100 : 0;
          return (
            <div key={kategori} className="rounded-lg border border-line p-4">
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-lg bg-forest-50 text-forest-800">
                  <KategoriIcon kategori={kategori} size={18} />
                </span>
                <p className="text-sm font-semibold">{kategori}</p>
              </div>
              <p className="mt-4 text-xl font-bold tracking-tight text-forest-950">{rupiah(jumlah)}</p>
              <div className="mt-3 h-1.5 rounded-full bg-line/70">
                <div className="h-full rounded-full bg-forest-900" style={{ width: `${bagian}%` }} />
              </div>
              <p className="mt-1.5 text-[11px] text-muted">{persen(bagian)} dari pendapatan</p>
              <p className="mt-3 text-[11px] leading-relaxed text-muted">{grup?.metode.map((m) => m.singkat).join(" · ")}</p>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
