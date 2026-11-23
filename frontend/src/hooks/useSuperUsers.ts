"use client";

import { useMemo, useState } from "react";
import { superClient } from "@/services/superClient";
import type { PeranAkun, Pengguna, StatusAkun } from "@/types";

export const FILTER_PERAN = ["Semua peran", "Super admin", "Pengelola", "Pedagang", "Pembeli"] as const;
export type FilterPeran = (typeof FILTER_PERAN)[number];

export const FILTER_STATUS = ["Semua status", "Aktif", "Menunggu", "Ditangguhkan"] as const;
export type FilterStatus = (typeof FILTER_STATUS)[number];
const STATUS: Record<Exclude<FilterStatus, "Semua status">, StatusAkun> = { Aktif: "aktif", Menunggu: "menunggu", Ditangguhkan: "ditangguhkan" };

const PERAN: Record<Exclude<FilterPeran, "Semua peran">, PeranAkun> = { "Super admin": "superadmin", Pengelola: "admin", Pedagang: "pedagang", Pembeli: "pembeli" };

/** Daftar seluruh akun untuk super admin: filter, ubah status (optimistis), dan membuat akun pengelola. */
export function useSuperUsers(initial: Pengguna[]) {
  const [items, setItems] = useState(initial);
  const [query, setQuery] = useState("");
  const [peran, setPeran] = useState<FilterPeran>("Semua peran");
  const [status, setStatus] = useState<FilterStatus>("Semua status");
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = query.toLowerCase();
    return items.filter(
      (u) =>
        (peran === "Semua peran" || u.role === PERAN[peran]) &&
        (status === "Semua status" || u.status === STATUS[status]) &&
        (u.nama + (u.email ?? "") + (u.toko ?? "") + (u.telepon ?? "")).toLowerCase().includes(q),
    );
  }, [items, query, peran, status]);

  /** Jumlah akun per peran dan yang masih menunggu, dari seluruh daftar (bukan hasil filter). */
  const ringkasan = useMemo(
    () => ({
      total: items.length,
      pembeli: items.filter((u) => u.role === "pembeli").length,
      pedagang: items.filter((u) => u.role === "pedagang").length,
      staf: items.filter((u) => u.role === "admin" || u.role === "superadmin").length,
      menunggu: items.filter((u) => u.status === "menunggu").length,
    }),
    [items],
  );

  const tampilkan = (id: number, status: StatusAkun) => setItems((list) => list.map((u) => (u.id === id ? { ...u, status } : u)));

  const ubahStatus = async (id: number, baru: StatusAkun) => {
    const lama = items.find((u) => u.id === id)?.status;
    if (!lama) return;
    setError(null);
    tampilkan(id, baru);
    const hasil = await superClient.ubahStatusAkun(id, baru);
    if (!hasil.ok) {
      tampilkan(id, lama);
      setError(hasil.message);
    }
  };

  return { rows, query, setQuery, peran, setPeran, status, setStatus, ringkasan, ubahStatus, error };
}
