import { ChefHat, CircleCheck, Clock } from "lucide-react";
import { Card } from "@/components/ui";
import { cx } from "@/lib/cn";

interface Props {
  baru: number;
  diproses: number;
  selesai: number;
}

export function OrderSummaryCards({ baru, diproses, selesai }: Props) {
  const items = [
    { n: baru, label: "Pesanan baru", note: "Segera konfirmasi pesanan", icon: Clock, box: "bg-gold-100 text-gold-600" },
    { n: diproses, label: "Sedang diproses", note: "Siapkan pesanan pelanggan", icon: ChefHat, box: "bg-forest-50 text-forest-800" },
    { n: selesai, label: "Pesanan selesai", note: "Terima kasih atas pelayanan Anda", icon: CircleCheck, box: "bg-forest-50 text-forest-800" },
  ];

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {items.map(({ n, label, note, icon: I, box }) => (
        <Card key={label} className="flex items-center gap-4 p-5">
          <span className={cx("grid size-12 place-items-center rounded-xl", box)}>
            <I size={22} />
          </span>
          <div>
            <p className="flex items-baseline gap-2">
              <span className="text-2xl font-bold">{n}</span>
              <span className="text-sm font-semibold">{label}</span>
            </p>
            <p className="mt-1 text-xs text-muted">{note}</p>
          </div>
        </Card>
      ))}
    </div>
  );
}
