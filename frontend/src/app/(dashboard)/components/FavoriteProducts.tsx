import Image from "next/image";
import Link from "next/link";
import { ArrowRight, TrendingUp } from "lucide-react";
import { Card, NoPhoto } from "@/components/ui";
import { rupiah } from "@/lib/format";
import type { ProdukFavorit } from "@/types";

export function FavoriteProducts({ items, rentang }: { items: ProdukFavorit[]; rentang: string }) {
  return (
    <Card className="p-6">
      <div className="flex items-start justify-between">
        <h2 className="text-lg font-semibold text-forest-950">Favorit pelanggan</h2>
        <TrendingUp size={18} className="text-gold-600" />
      </div>
      <p className="mt-5 text-xs text-muted">Produk terlaris · {rentang}</p>
      {items.length === 0 && <p className="mt-5 text-sm text-muted">Belum ada pesanan pada periode ini.</p>}
      <ul className="mt-5 space-y-5">
        {items.map((f) => (
          <li key={f.nama} className="flex items-center gap-4">
            {f.foto ? <Image src={f.foto} alt={f.nama} width={48} height={48} className="size-12 rounded-lg object-cover" /> : <NoPhoto className="size-12 rounded-lg" />}
            <div className="flex-1">
              <p className="text-sm font-semibold">{f.nama}</p>
              <p className="mt-0.5 text-xs text-muted">{f.porsi} porsi</p>
            </div>
            <span className="self-end text-xs font-semibold">{rupiah(f.total)}</span>
          </li>
        ))}
      </ul>
      <Link href="/laporan" className="mt-7 inline-flex items-center gap-1.5 text-sm font-semibold text-forest-950 hover:underline">
        Lihat performa semua produk <ArrowRight size={14} />
      </Link>
    </Card>
  );
}
