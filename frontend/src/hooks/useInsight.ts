"use client";

import { useState } from "react";
import { aiClient } from "@/services/aiClient";
import type { Insight } from "@/types";

export function useInsight(initial: Insight | null) {
  const [insight, setInsight] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buat = async () => {
    setPending(true);
    setError(null);
    const res = await aiClient.buatInsight();
    setPending(false);
    if (!res.ok) return setError(res.message);
    setInsight(res.data);
  };

  /** Verifikasi manual: insight hanya dianggap dipakai setelah pedagang menyetujui. */
  const tinjau = async (status: "disetujui" | "ditolak") => {
    if (!insight) return;
    setError(null);
    const res = await aiClient.tinjauInsight(insight.id, status);
    if (!res.ok) return setError(res.message);
    setInsight({ ...insight, status });
  };

  return { insight, pending, error, buat, tinjau };
}
