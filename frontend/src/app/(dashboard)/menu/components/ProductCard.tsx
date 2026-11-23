import Image from "next/image";
import { MoreHorizontal } from "lucide-react";
import { Toggle } from "@/components/form";
import { btn, Card, NoPhoto } from "@/components/ui";
import { cx } from "@/lib/cn";
import { rupiah } from "@/lib/format";
import { STOK_MENIPIS } from "@/lib/constants";
import type { Produk } from "@/types";

interface Props {
  produk: Produk;
  onToggle: (aktif: boolean) => void;
  onEdit: () => void;
}

export function ProductCard({ produk: p, onToggle, onEdit }: Props) {
  const habis = p.stok === 0;
  const menipis = !habis && p.stok <= STOK_MENIPIS;

  return (
    <Card className="overflow-hidden">
      <div className="relative h-[130px]">
        {/* Foto unggahan datang dari backend (alamat dinamis), jadi tidak lewat optimasi gambar Next */}
        {p.foto ? <Image src={p.foto} alt={p.nama} fill sizes="270px" unoptimized={p.foto.startsWith("http")} className="object-cover" /> : <NoPhoto className="absolute inset-0" />}
        <span className={cx("absolute left-3 top-3 flex items-center gap-1.5 rounded-md bg-white/95 px-2 py-1 text-xs font-medium", habis ? "text-danger" : "text-forest-700")}>
          <span className="size-1.5 rounded-full bg-current" />
          {habis ? "Habis" : "Tersedia"}
        </span>
        <button className="absolute right-3 top-3 grid size-7 place-items-center rounded-md bg-white text-forest-950" aria-label={`Opsi ${p.nama}`}>
          <MoreHorizontal size={14} />
        </button>
      </div>
      <div className="p-4">
        <p className="text-[11px] text-muted">{p.kategori}</p>
        <p className="mt-2 font-semibold">{p.nama}</p>
        <div className="mt-3 flex items-baseline justify-between">
          <span className="font-bold">{rupiah(p.harga)}</span>
          <span className={cx("text-[11px]", habis ? "text-danger" : menipis ? "text-gold-600" : "text-muted")}>Stok: {p.stok}</span>
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
          <label className="flex items-center gap-2 text-[11px] text-muted">
            <Toggle checked={p.aktif} onChange={onToggle} label={`Aktifkan ${p.nama}`} />
            {p.aktif ? "Aktif" : "Nonaktif"}
          </label>
          <button type="button" onClick={onEdit} aria-label={`Edit ${p.nama}`} className={`${btn.outline} px-5 py-2`}>
            Edit
          </button>
        </div>
      </div>
    </Card>
  );
}
