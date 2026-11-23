"use client";

import { useMemo, useState } from "react";
import type { JenisTransaksi, Transaksi } from "@/types";

export function useTransactions(initial: Transaksi[]) {
  const [query, setQuery] = useState("");
  const [jenis, setJenis] = useState<JenisTransaksi>("Semua jenis");

  const rows = useMemo(
    () =>
      initial.filter((t) => {
        const cocokJenis = jenis === "Semua jenis" || (jenis === "Pendapatan" ? t.jumlah > 0 : t.jumlah < 0);
        return cocokJenis && (t.id + t.ket + t.kategori).toLowerCase().includes(query.toLowerCase());
      }),
    [initial, jenis, query],
  );

  return { rows, query, setQuery, jenis, setJenis };
}
