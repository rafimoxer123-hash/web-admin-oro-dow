import type { Insight, JawabanAsisten, StatusInsight } from "@/types";
import { ApiError, request } from "./api";

type Hasil<T> = { ok: true; data: T } | { ok: false; message: string };

async function panggil<T>(url: string, method: "POST" | "PATCH", body?: unknown): Promise<Hasil<T>> {
  try {
    const res = await request<{ ok: boolean; data: T }>(url, { method, body: JSON.stringify(body ?? {}) });
    return { ok: true, data: res.data };
  } catch (e) {
    return { ok: false, message: e instanceof ApiError ? e.message : "Tidak dapat terhubung ke server." };
  }
}

// Dipanggil dari browser (komponen/hook). Lewat route handler Next karena token ada di cookie httpOnly.
export const aiClient = {
  buatInsight: () => panggil<Insight>("/api/insights", "POST"),
  tinjauInsight: (id: number, status: Exclude<StatusInsight, "draf">) => panggil<{ id: number; status: StatusInsight }>(`/api/insights/${id}/status`, "PATCH", { status }),
  /** `riwayat`: giliran sebelumnya dalam obrolan yang sama, agar pertanyaan lanjutan dipahami. */
  tanya: (pertanyaan: string, riwayat: { pertanyaan: string; jawaban: string }[] = []) => panggil<JawabanAsisten>("/api/assistant", "POST", { pertanyaan, riwayat }),
};
