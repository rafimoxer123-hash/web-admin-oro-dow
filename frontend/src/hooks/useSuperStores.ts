"use client";

import { useMemo, useState } from "react";
import { superClient } from "@/services/superClient";
import type { StatusAkun, TokoSuper } from "@/types";

export const FILTER_STATUS_TOKO = ["Semua status", "Aktif", "Menunggu verifikasi", "Ditangguhkan"] as const;
export type FilterStatusToko = (typeof FILTER_STATUS_TOKO)[number];

const COCOK: Record<Exclude<FilterStatusToko, "Semua status">, StatusAkun> = { Aktif: "aktif", "Menunggu verifikasi": "menunggu", Ditangguhkan: "ditangguhkan" };

/** Daftar seluruh toko untuk super admin: pencarian, filter status, dan ubah status (optimistis, dikembalikan bila ditolak). */
export function useSuperStores(initial: TokoSuper[]) {
  const [items, setItems] = useState(initial);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<FilterStatusToko>("Semua status");
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = query.toLowerCase();
    return items.filter((t) => (status === "Semua status" || t.status === COCOK[status]) && (t.nama + t.pemilik + (t.email ?? "") + t.lokasi).toLowerCase().includes(q));
  }, [items, query, status]);

  const tampilkan = (id: number, s: StatusAkun) => setItems((list) => list.map((t) => (t.id === id ? { ...t, status: s } : t)));

  const ubahStatus = async (id: number, baru: StatusAkun) => {
    const lama = items.find((t) => t.id === id)?.status;
    if (!lama) return;
    setError(null);
    tampilkan(id, baru);
    const hasil = await superClient.ubahStatusToko(id, baru);
    if (!hasil.ok) {
      tampilkan(id, lama);
      setError(hasil.message);
    }
  };

  const hitung = (s: StatusAkun) => items.filter((t) => t.status === s).length;
  return { rows, query, setQuery, status, setStatus, ubahStatus, error, total: items.length, aktif: hitung("aktif"), menunggu: hitung("menunggu"), ditangguhkan: hitung("ditangguhkan") };
}
