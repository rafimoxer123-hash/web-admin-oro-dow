"use client";

import { Check, Sparkles, TriangleAlert, X } from "lucide-react";
import { Badge, btn, Card, type Tone } from "@/components/ui";
import { useInsight } from "@/hooks/useInsight";
import type { Insight, RekomendasiInsight } from "@/types";

const PRIORITAS: Record<RekomendasiInsight["prioritas"], { tone: Tone; label: string }> = {
  tinggi: { tone: "red", label: "Prioritas tinggi" },
  sedang: { tone: "gold", label: "Prioritas sedang" },
  rendah: { tone: "gray", label: "Prioritas rendah" },
};

const STATUS: Record<Insight["status"], { tone: Tone; label: string }> = {
  draf: { tone: "gold", label: "Menunggu tinjauan Anda" },
  disetujui: { tone: "green", label: "Disetujui" },
  ditolak: { tone: "red", label: "Ditolak" },
};

const namaSumber = (s: string) => (s.startsWith("gemini") ? `Dibuat oleh AI (${s.replace("gemini:", "")})` : "Dibuat dengan aturan lokal (tanpa LLM)");

export function InsightCard({ initial }: { initial: Insight | null }) {
  const { insight, pending, error, buat, tinjau } = useInsight(initial);

  return (
    <Card className="mt-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-forest-950">
            <Sparkles size={18} className="text-gold-600" /> Insight keuangan AI
          </h2>
          <p className="mt-1 text-xs text-muted">Analisis angka laporan dan stok. Tinjau dulu sebelum dipakai: AI bisa keliru.</p>
        </div>
        <button type="button" onClick={buat} disabled={pending} className={btn.primary}>
          {pending ? "Menganalisis…" : insight ? "Buat ulang insight" : "Buat insight"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {!insight && !error && <p className="mt-6 text-sm text-muted">Belum ada insight. Tekan “Buat insight” untuk menganalisis laporan bulan terakhir.</p>}

      {insight && (
        <div className="mt-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS[insight.status].tone}>{STATUS[insight.status].label}</Badge>
            <span className="text-xs text-muted">
              Periode {insight.periode} · {namaSumber(insight.sumber)}
            </span>
          </div>

          {insight.peringatan && (
            <p role="status" className="mt-4 rounded-lg bg-gold-50 px-4 py-3 text-xs leading-relaxed text-forest-950">
              <span className="font-semibold">AI belum terpakai.</span> {insight.peringatan}
            </p>
          )}

          <p className="mt-4 text-sm leading-relaxed text-forest-950">{insight.keluaran.ringkasan}</p>

          {insight.keluaran.anomali.length > 0 && (
            <ul className="mt-5 space-y-3">
              {insight.keluaran.anomali.map((a) => (
                <li key={a.judul} className="flex gap-3 rounded-lg bg-gold-50 p-4">
                  <TriangleAlert size={18} className="mt-0.5 shrink-0 text-gold-600" />
                  <div>
                    <p className="text-sm font-semibold">{a.judul}</p>
                    <p className="mt-1 text-xs text-muted">{a.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {insight.keluaran.rekomendasi.length > 0 && (
            <>
              <h3 className="mt-6 text-sm font-semibold text-forest-950">Rekomendasi</h3>
              <ul className="mt-3 grid gap-3 md:grid-cols-2">
                {insight.keluaran.rekomendasi.map((r) => (
                  <li key={r.judul} className="rounded-lg border border-line p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold">{r.judul}</p>
                      <Badge tone={PRIORITAS[r.prioritas].tone} dot={false}>
                        {PRIORITAS[r.prioritas].label}
                      </Badge>
                    </div>
                    <p className="mt-2 text-xs text-muted">{r.alasan}</p>
                    <p className="mt-3 text-[11px] text-muted">Keyakinan {Math.round(r.keyakinan * 100)}%</p>
                  </li>
                ))}
              </ul>
            </>
          )}

          {insight.status === "draf" && (
            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
              <p className="mr-auto text-xs text-muted">Apakah insight ini masuk akal?</p>
              <button type="button" className={btn.outline} onClick={() => tinjau("ditolak")}>
                <X size={14} /> Tolak
              </button>
              <button type="button" className={btn.primary} onClick={() => tinjau("disetujui")}>
                <Check size={14} /> Setujui
              </button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
