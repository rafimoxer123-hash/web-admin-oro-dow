"use client";

import { useState } from "react";
import type { KelompokMetodeBayar } from "@/types";

/** Status aktif tiap metode pembayaran yang diterima toko. */
export function usePaymentSettings(groups: KelompokMetodeBayar[]) {
  const [aktif, setAktif] = useState<Record<string, boolean>>(() => Object.fromEntries(groups.flatMap((g) => g.metode.map((m) => [m.id, m.aktif]))));
  const toggle = (id: string, value: boolean) => setAktif((a) => ({ ...a, [id]: value }));
  return { aktif, toggle };
}
