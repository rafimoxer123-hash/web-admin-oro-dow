"use client";

import { useMemo, useState } from "react";
import { superClient } from "@/services/superClient";
import type { HargaAcuanItem } from "@/types";

type Data = Omit<HargaAcuanItem, "id">;

/** Mengelola daftar harga acuan pasar (tambah, ubah, hapus) untuk super admin. */
export function usePriceRanges(initial: HargaAcuanItem[]) {
  const [items, setItems] = useState(initial);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo(() => items.filter((h) => h.kataKunci.includes(query.trim().toLowerCase())), [items, query]);
  const urut = (list: HargaAcuanItem[]) => [...list].sort((a, b) => a.kataKunci.localeCompare(b.kataKunci));

  /** Mengembalikan pesan galat bila gagal, null bila berhasil. */
  const tambah = async (data: Data): Promise<string | null> => {
    const hasil = await superClient.tambahHarga(data);
    if (!hasil.ok) return hasil.message;
    setItems((list) => urut([...list, { id: hasil.data.id, ...data }]));
    return null;
  };

  const ubah = async (id: number, data: Data): Promise<string | null> => {
    const hasil = await superClient.ubahHarga(id, data);
    if (!hasil.ok) return hasil.message;
    setItems((list) => urut(list.map((h) => (h.id === id ? { id, ...data } : h))));
    return null;
  };

  const hapus = async (id: number) => {
    setError(null);
    const hasil = await superClient.hapusHarga(id);
    if (!hasil.ok) return setError(hasil.message);
    setItems((list) => list.filter((h) => h.id !== id));
  };

  return { rows, query, setQuery, tambah, ubah, hapus, error, total: items.length };
}
