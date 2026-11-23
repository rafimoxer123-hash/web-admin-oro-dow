"use client";

import { useEffect, useState } from "react";
import { priceClient } from "@/services/priceClient";
import type { AcuanHarga } from "@/types";

/** Rentang harga wajar untuk nama + kategori yang sedang diketik (ditunda 350 ms agar tidak menembak server tiap huruf). */
export function useHargaAcuan(nama: string, kategori: string) {
  const [hasil, setHasil] = useState<{ kunci: string; acuan: AcuanHarga | null } | null>(null);
  const kunci = `${nama.trim()}\u0000${kategori}`;

  useEffect(() => {
    if (!kategori) return;
    let batal = false;
    const tunda = setTimeout(async () => {
      const acuan = await priceClient.cari(nama.trim(), kategori);
      if (!batal) setHasil({ kunci, acuan });
    }, 350);
    return () => {
      batal = true;
      clearTimeout(tunda);
    };
  }, [nama, kategori, kunci]);

  return hasil?.kunci === kunci ? hasil.acuan : null;
}
