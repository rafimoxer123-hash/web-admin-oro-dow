import { Store } from "lucide-react";
import { Badge } from "@/components/ui";
import type { Toko } from "@/types";

export function StoreStatusBanner({ toko }: { toko: Toko }) {
  return (
    <div className="mb-6 flex items-center gap-4 rounded-xl bg-forest-50 px-5 py-4">
      <Store size={24} className="text-forest-800" />
      <div className="flex-1">
        <p className="text-sm font-semibold text-forest-950">Warung Anda buka dan siap menerima pesanan</p>
        <p className="mt-0.5 text-xs text-muted">
          Jam operasional {toko.jam} · {toko.lokasi}
        </p>
      </div>
      <Badge tone="green" className="bg-transparent">
        Toko buka
      </Badge>
    </div>
  );
}
