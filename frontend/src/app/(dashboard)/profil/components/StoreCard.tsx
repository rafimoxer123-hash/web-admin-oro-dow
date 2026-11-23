"use client";

import Image from "next/image";
import { useRef } from "react";
import { MapPin, Store } from "lucide-react";
import { Badge, btn, Card } from "@/components/ui";
import { BATAS_FOTO_MB, useStorePhoto } from "@/hooks/useStorePhoto";
import type { Toko } from "@/types";

export function StoreCard({ toko }: { toko: Toko }) {
  const input = useRef<HTMLInputElement>(null);
  const { foto, pending, error, pilih } = useStorePhoto(toko.foto);

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-forest-950">Profil toko</h2>
        <Store size={18} />
      </div>

      {foto ? (
        // Foto unggahan berasal dari backend (alamat dinamis), jadi memakai <img> biasa
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto} alt={`Foto ${toko.nama}`} className="mt-5 h-[186px] w-full rounded-lg object-cover" />
      ) : (
        <Image src="/images/profil-toko.png" alt="Foto warung" width={264} height={186} className="mt-5 h-[186px] w-full rounded-lg object-cover" />
      )}

      <div className="mt-5 text-center">
        <input ref={input} type="file" accept="image/png,image/jpeg" onChange={pilih} className="hidden" aria-label="Pilih foto toko" />
        <button type="button" onClick={() => input.current?.click()} disabled={pending} className={btn.soft}>
          {pending ? "Mengunggah…" : "Ubah Foto Toko"}
        </button>
        <p className="mt-3 text-[11px] text-muted">JPG atau PNG · Maks. {BATAS_FOTO_MB} MB</p>
        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-danger-50 px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}
      </div>

      <div className="mt-6 border-t border-line pt-6">
        <p className="text-xl font-bold">{toko.nama}</p>
        <p className="mt-3 flex items-center gap-2 text-sm text-muted">
          <MapPin size={14} /> {toko.lokasi}, Pasar Oro-Oro Dowo
        </p>
        <Badge tone="green" className="mt-3">
          Toko buka
        </Badge>
      </div>
    </Card>
  );
}
