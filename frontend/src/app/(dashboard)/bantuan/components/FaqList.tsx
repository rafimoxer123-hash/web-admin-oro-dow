"use client";

import { ChevronDown, Info, MessageCircle } from "lucide-react";
import { SearchInput } from "@/components/form";
import { Card } from "@/components/ui";
import { useFaq } from "@/hooks/useFaq";
import { cx } from "@/lib/cn";
import type { Faq } from "@/types";

export function FaqList({ items }: { items: Faq[] }) {
  const { list, open, toggle, query, setQuery } = useFaq(items);

  return (
    <div>
      <h2 className="text-lg font-semibold text-forest-950">Pertanyaan yang sering diajukan</h2>
      <p className="mb-5 mt-1 text-xs text-muted">Panduan praktis untuk kebutuhan sehari-hari pedagang.</p>
      <SearchInput value={query} onChange={setQuery} placeholder="Cari pertanyaan atau topik bantuan..." className="mb-4" />

      <div className="space-y-4">
        {list.map((f) => {
          const isOpen = open === f.index;
          return (
            <Card key={f.index} className="px-5 py-4">
              <button className="flex w-full items-start justify-between gap-4 text-left" aria-expanded={isOpen} onClick={() => toggle(f.index)}>
                <span>
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-muted">{f.kategori}</span>
                  <span className="mt-2 block font-semibold text-forest-950">{f.tanya}</span>
                </span>
                <ChevronDown size={16} className={cx("mt-3 shrink-0 transition", isOpen && "rotate-180")} />
              </button>
              {isOpen && (
                <div className="mt-3">
                  <p className="text-sm leading-relaxed text-muted">{f.jawab}</p>
                  <p className="mt-4 flex items-center gap-2 rounded-lg bg-forest-50 px-4 py-3 text-xs">
                    <Info size={14} className="shrink-0" /> {f.catatan}
                  </p>
                </div>
              )}
            </Card>
          );
        })}
        {list.length === 0 && <p className="py-10 text-center text-sm text-muted">Tidak ada topik yang cocok dengan pencarian Anda.</p>}
      </div>
      <p className="mt-4 flex items-center gap-2 text-xs text-muted">
        <MessageCircle size={16} /> Belum menemukan jawaban? Sampaikan pertanyaan melalui kontak pengelola.
      </p>
    </div>
  );
}
