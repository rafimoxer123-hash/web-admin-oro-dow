"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { BATAS_FOTO_MB, periksaFoto } from "@/lib/media";

interface Props {
  label: string;
  /** Berkas terpilih; null bila belum ada */
  value: File | null;
  onChange: (berkas: File | null) => void;
  /** Foto yang sudah ada (mode edit), ditampilkan selama belum ada pilihan baru */
  awal?: string | null;
  /** Galat dari luar (mis. dari server); galat pemeriksaan berkas dikelola di sini */
  error?: string;
}

/** Pemilih foto dengan pratinjau. Hanya JPG/PNG sampai 2 MB; berkas lain ditolak dengan pesan di bawahnya. */
export function PhotoField({ label, value, onChange, error, awal }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [pratinjau, setPratinjau] = useState<{ berkas: File; src: string } | null>(null);
  const [galat, setGalat] = useState<string | null>(null);

  useEffect(() => {
    if (!value) return;
    const pembaca = new FileReader();
    pembaca.onload = () => {
      if (typeof pembaca.result === "string") setPratinjau({ berkas: value, src: pembaca.result });
    };
    pembaca.onerror = () => setGalat("Foto tidak dapat dibaca.");
    pembaca.readAsDataURL(value);
    return () => {
      if (pembaca.readyState === FileReader.LOADING) pembaca.abort();
    };
  }, [value]);

  const pilih = (berkas: File | undefined) => {
    if (!berkas) return;
    const salah = periksaFoto(berkas);
    setGalat(salah);
    if (!salah) onChange(berkas);
  };

  const pesan = galat ?? error;
  const srcPratinjau = pratinjau?.berkas === value ? pratinjau.src : null;
  const tampil = srcPratinjau ?? awal ?? null;

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-forest-950">
        {label} <span className="font-normal text-muted">(opsional)</span>
      </p>
      <input ref={input} type="file" accept="image/png,image/jpeg" className="hidden" aria-label={label} onChange={(e) => (pilih(e.target.files?.[0]), (e.target.value = ""))} />

      {tampil ? (
        <div className="relative w-full overflow-hidden rounded-lg border border-line">
          {/* Pratinjau berkas lokal (blob), tidak cocok untuk next/image */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={tampil} alt="Pratinjau foto" className="h-40 w-full object-cover" />
          {srcPratinjau ? (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setGalat(null);
              }}
              aria-label="Batalkan foto pilihan"
              className="absolute right-2 top-2 grid size-8 place-items-center rounded-md bg-white/95 text-forest-950 shadow hover:bg-white"
            >
              <X size={16} />
            </button>
          ) : (
            <button type="button" onClick={() => input.current?.click()} className="absolute bottom-2 right-2 rounded-md bg-white/95 px-3 py-1.5 text-xs font-semibold text-forest-950 shadow hover:bg-white">
              Ganti foto
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex h-32 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-page text-sm text-muted transition hover:border-forest-700 hover:text-forest-950"
        >
          <ImagePlus size={22} />
          Pilih foto produk
          <span className="text-[11px]">JPG atau PNG · Maks. {BATAS_FOTO_MB} MB</span>
        </button>
      )}

      {pesan && (
        <p role="alert" className="mt-2 text-xs text-danger">
          {pesan}
        </p>
      )}
    </div>
  );
}
