import { CircleCheck, Package, PackageX, TriangleAlert } from "lucide-react";
import { Card } from "@/components/ui";
import type { StatistikProduk } from "@/types";

export function ProductStats({ stats }: { stats: StatistikProduk }) {
  const items = [
    { n: stats.total, label: "Total produk", icon: Package, color: "text-forest-800" },
    { n: stats.aktif, label: "Produk aktif", icon: CircleCheck, color: "text-forest-800" },
    { n: stats.habis, label: "Stok habis", icon: PackageX, color: "text-forest-800" },
    { n: stats.menipis, label: "Stok menipis", icon: TriangleAlert, color: "text-gold-600" },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map(({ n, label, icon: I, color }) => (
        <Card key={label} className="flex items-center gap-4 px-6 py-5">
          <I size={26} className={color} />
          <div>
            <p className="text-2xl font-bold leading-none">{n}</p>
            <p className="mt-1.5 text-xs text-muted">{label}</p>
          </div>
        </Card>
      ))}
    </div>
  );
}
