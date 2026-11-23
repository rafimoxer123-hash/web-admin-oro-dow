"use client";

import { useMemo, useState } from "react";
import { merchantClient } from "@/services/merchantClient";
import type { Pedagang, StatusPedagang } from "@/types";

export const FILTER_STATUS = ["Semua status", "Menunggu verifikasi", "Aktif"] as const;
export type FilterStatus = (typeof FILTER_STATUS)[number];

export function useMerchants(initial: Pedagang[]) {
  const [items, setItems] = useState(initial);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<FilterStatus>("Semua status");
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = query.toLowerCase();
    return items.filter((p) => {
      const cocokStatus = status === "Semua status" || (status === "Aktif" ? p.status === "aktif" : p.status === "menunggu");
      return cocokStatus && (p.toko + p.pemilik + (p.email ?? "") + p.lapak).toLowerCase().includes(q);
    });
  }, [items, query, status]);

  const tampilkan = (id: number, s: StatusPedagang) => setItems((list) => list.map((p) => (p.id === id ? { ...p, status: s } : p)));

  /** Tampilan diperbarui dulu, dikembalikan bila backend menolak. */
  const ubahStatus = async (id: number, baru: StatusPedagang) => {
    const lama = items.find((p) => p.id === id)?.status;
    if (!lama) return;
    setError(null);
    tampilkan(id, baru);
    const result = await merchantClient.setStatus(id, baru);
    if (!result.ok) {
      tampilkan(id, lama);
      setError(result.message ?? "Gagal mengubah status pedagang.");
    }
  };

  const menunggu = items.filter((p) => p.status === "menunggu").length;
  return { rows, query, setQuery, status, setStatus, ubahStatus, error, total: items.length, menunggu, aktif: items.filter((p) => p.status === "aktif").length };
}
