"use client";

import { useState, type ChangeEvent } from "react";
import { BATAS_FOTO_MB, periksaFoto } from "@/lib/media";
import { storeClient } from "@/services/storeClient";

export { BATAS_FOTO_MB };

/** Memilih, memeriksa, lalu mengunggah foto toko. `foto` memuat pratinjau selama dan setelah unggah. */
export function useStorePhoto(awal: string | null) {
  const [foto, setFoto] = useState(awal);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pilih = async (e: ChangeEvent<HTMLInputElement>) => {
    const berkas = e.target.files?.[0];
    e.target.value = ""; // memungkinkan memilih berkas yang sama lagi
    if (!berkas) return;

    setError(null);
    const salah = periksaFoto(berkas);
    if (salah) return setError(salah);

    const sebelumnya = foto;
    const pratinjau = URL.createObjectURL(berkas);
    setFoto(pratinjau);
    setPending(true);
    const res = await storeClient.unggahFoto(berkas);
    setPending(false);
    URL.revokeObjectURL(pratinjau);

    if (!res.ok) {
      setFoto(sebelumnya);
      return setError(res.message);
    }
    setFoto(res.data.foto);
  };

  return { foto, pending, error, pilih };
}
