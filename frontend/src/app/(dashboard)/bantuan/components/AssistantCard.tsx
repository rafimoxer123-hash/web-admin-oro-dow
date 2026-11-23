"use client";

import { useEffect, useRef } from "react";
import { Bot, MessageSquarePlus, Send, Trash2 } from "lucide-react";
import { btn, Card } from "@/components/ui";
import { useAssistant } from "@/hooks/useAssistant";
import type { JawabanAsisten } from "@/types";

const CONTOH = ["Bagaimana cara menambah produk baru?", "Kenapa akun saya belum bisa masuk?", "Bagaimana pendapatan dihitung?"];

const keterangan = (mode: string) =>
  mode.startsWith("gemini-umum") ? "Jawaban umum dari AI, bukan panduan resmi pasar. Untuk aturan pasar, pastikan ke pengelola." : mode.startsWith("gemini") ? "Dijawab AI dari panduan" : "Dicari dari panduan (tanpa LLM)";

function Jawaban({ j }: { j: JawabanAsisten }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold-50 text-gold-600">
        <Bot size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-line text-sm leading-relaxed text-forest-950">{j.jawaban}</p>
        {j.sumber.length > 0 && <p className="mt-3 text-[11px] text-muted">Sumber: {j.sumber.map((s) => s.pertanyaan).join(" · ")}</p>}
        <p className="mt-1 text-[11px] text-muted">{keterangan(j.mode)}</p>
        {j.niat && <p className="mt-1 text-[11px] text-muted">Niat terdeteksi (model ML): {j.niat.nama} · keyakinan {Math.round(j.niat.keyakinan * 100)}%</p>}
        {j.peringatan && <p className="mt-1 text-[11px] text-danger">AI belum terpakai: {j.peringatan}</p>}
      </div>
    </div>
  );
}

export function AssistantCard() {
  const { pertanyaan, setPertanyaan, obrolan, aktif, aktifId, setAktifId, pending, error, kirim, baru, hapus } = useAssistant();
  const dasar = useRef<HTMLDivElement>(null);

  // Gulir ke pesan terbaru setiap ada pesan baru atau sedang menunggu jawaban
  useEffect(() => {
    dasar.current?.scrollIntoView({ block: "end" });
  }, [aktif?.pesan.length, pending, aktifId]);

  return (
    <Card className="mb-6 overflow-hidden">
      <div className="grid md:grid-cols-[260px_1fr]">
        {/* Riwayat obrolan di sisi kiri, seperti Gemini */}
        <aside className="flex max-h-56 flex-col border-b border-line bg-page md:h-[400px] md:max-h-none md:border-b-0 md:border-r">
          <div className="p-4">
            <button type="button" onClick={baru} className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-line bg-white text-sm font-medium text-forest-950 hover:bg-forest-50">
              <MessageSquarePlus size={16} /> Obrolan baru
            </button>
          </div>
          <p className="px-5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Riwayat</p>
          <ul className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
            {obrolan.length === 0 && <li className="px-2 py-3 text-xs text-muted">Belum ada obrolan. Pertanyaan Anda akan tersimpan di sini.</li>}
            {obrolan.map((o) => (
              <li key={o.id} className="group relative">
                <button
                  type="button"
                  onClick={() => setAktifId(o.id)}
                  aria-current={o.id === aktifId}
                  className={`w-full truncate rounded-lg px-3 py-2.5 pr-9 text-left text-sm transition ${o.id === aktifId ? "bg-forest-100 font-semibold text-forest-950" : "text-forest-950/80 hover:bg-white"}`}
                >
                  {o.judul}
                </button>
                <button
                  type="button"
                  onClick={() => hapus(o.id)}
                  aria-label={`Hapus obrolan ${o.judul}`}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted opacity-0 transition hover:bg-white hover:text-danger focus:opacity-100 group-hover:opacity-100"
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {/* Percakapan */}
        <section className="flex h-[400px] min-w-0 flex-col">
          <header className="border-b border-line px-6 py-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-forest-950">
              <Bot size={18} className="text-gold-600" /> Tanya asisten
            </h2>
            <p className="mt-1 text-xs text-muted">Tanyakan apa saja. Jawaban memakai panduan pasar bila ada; selain itu dijawab AI secara umum.</p>
          </header>

          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5" aria-live="polite">
            {!aktif && !pending && (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className="text-sm font-semibold text-forest-950">Apa yang ingin Anda tanyakan?</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {CONTOH.map((c) => (
                    <button key={c} type="button" onClick={() => setPertanyaan(c)} className="rounded-full border border-line px-3 py-1.5 text-xs text-muted hover:bg-page hover:text-forest-950">
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {aktif?.pesan.map((p, i) => (
              <div key={`${i}-${p.pertanyaan}`} className="space-y-4">
                <div className="flex justify-end">
                  <p className="max-w-[80%] rounded-2xl rounded-br-sm bg-forest-950 px-4 py-2.5 text-sm text-white">{p.pertanyaan}</p>
                </div>
                <Jawaban j={p.jawaban} />
              </div>
            ))}

            {pending && <p className="text-sm text-muted">Asisten sedang mengetik…</p>}
            <div ref={dasar} />
          </div>

          <div className="border-t border-line px-6 py-3">
            {error && (
              <p role="alert" className="mb-3 rounded-lg bg-danger-50 px-4 py-2.5 text-sm text-danger">
                {error}
              </p>
            )}
            <form onSubmit={kirim} className="flex gap-3">
              <input
                value={pertanyaan}
                onChange={(e) => setPertanyaan(e.target.value)}
                maxLength={300}
                placeholder="Tulis pertanyaan Anda…"
                aria-label="Pertanyaan untuk asisten"
                className="h-11 flex-1 rounded-lg border border-line bg-white px-3.5 text-sm outline-none placeholder:text-muted/70 focus:border-forest-700 focus:ring-2 focus:ring-forest-100"
              />
              <button type="submit" disabled={pending} className={btn.primary}>
                <Send size={14} /> {pending ? "Mencari…" : "Tanya"}
              </button>
            </form>
          </div>
        </section>
      </div>
    </Card>
  );
}
