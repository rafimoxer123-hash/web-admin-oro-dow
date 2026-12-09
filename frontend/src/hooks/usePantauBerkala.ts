"use client";

import { useEffect, useEffectEvent, useState } from "react";

/** Jeda antar pemeriksaan selama pembayaran online masih ditunggu. */
export const JEDA_PANTAU_BAYAR_MS = 15_000;

/** Jeda terpanjang setelah pemeriksaan gagal berturut-turut. */
export const JEDA_PANTAU_MAKS_MS = 5 * 60_000;

/**
 * Menjalankan `periksa` tiap `jedaMs` (bawaan 15 detik) selama `aktif` (mis. selama ada pesanan online yang belum
 * dibayar). Jeda saat tab tersembunyi; terlihat lagi: langsung periksa. `periksa` mengembalikan false bila gagal
 * (mis. 429 dari pembatas backend atau server tidak terjangkau): jeda berikutnya dilipatgandakan (15 detik menjadi
 * 30 detik, 1 menit, … paling lama 5 menit) agar server tidak terus dibebani, lalu kembali ke `jedaMs` setelah berhasil.
 * @returns true bila pemeriksaan terakhir gagal (selama aktif)
 */
export function usePantauBerkala(aktif: boolean, periksa: () => Promise<boolean> | boolean, jedaMs = JEDA_PANTAU_BAYAR_MS): boolean {
  const [gagal, setGagal] = useState(false);
  const jalankan = useEffectEvent(periksa);

  useEffect(() => {
    if (!aktif) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let berjalan = false;
    let berhenti = false;
    let gagalBeruntun = 0;

    function jadwalkan() {
      clearTimeout(timer);
      if (!berhenti && !document.hidden) timer = setTimeout(pantau, Math.min(jedaMs * 2 ** gagalBeruntun, JEDA_PANTAU_MAKS_MS));
    }
    async function pantau() {
      if (berjalan || berhenti || document.hidden) return;
      berjalan = true;
      let berhasil = false;
      try {
        berhasil = await jalankan();
      } catch {
        // dianggap gagal; dicoba lagi pada jadwal berikutnya
      }
      berjalan = false;
      if (berhenti) return;
      gagalBeruntun = berhasil ? 0 : Math.min(gagalBeruntun + 1, 5);
      setGagal(!berhasil);
      jadwalkan();
    }
    function saatVisibilitas() {
      if (document.hidden) clearTimeout(timer);
      else void pantau();
    }

    jadwalkan();
    document.addEventListener("visibilitychange", saatVisibilitas);
    return () => {
      berhenti = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", saatVisibilitas);
      setGagal(false);
    };
  }, [aktif, jedaMs]);

  return aktif && gagal;
}
