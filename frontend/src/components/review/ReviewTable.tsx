"use client";

import { useMemo, useState } from "react";
import { FilterSelect, SearchInput } from "@/components/form";
import { Card } from "@/components/ui";
import { tanggalWaktu } from "@/lib/format";
import type { Ulasan } from "@/types";
import { Stars } from "./ReviewSummary";

const FILTER_BINTANG = ["Semua bintang", "5 bintang", "4 bintang", "3 bintang", "2 bintang", "1 bintang"] as const;
type FilterBintang = (typeof FILTER_BINTANG)[number];

/**
 * Daftar ulasan pembeli dengan pencarian dan filter bintang.
 * `tampilkanToko` dipakai di ruang super admin (kolom toko, email pembeli, dan filter toko).
 */
export function ReviewTable({ ulasan, tampilkanToko = false }: { ulasan: Ulasan[]; tampilkanToko?: boolean }) {
  const [query, setQuery] = useState("");
  const [bintang, setBintang] = useState<FilterBintang>("Semua bintang");
  const [toko, setToko] = useState("Semua toko");

  const daftarToko = useMemo(() => ["Semua toko", ...new Set(ulasan.map((u) => u.toko ?? "").filter(Boolean))], [ulasan]);

  const tampil = useMemo(() => {
    const q = query.toLowerCase();
    const b = bintang === "Semua bintang" ? null : Number(bintang[0]);
    return ulasan.filter(
      (u) =>
        (b === null || u.rating === b) &&
        (toko === "Semua toko" || u.toko === toko) &&
        `${u.pembeli} ${u.komentar ?? ""} ${u.toko ?? ""} ${u.email ?? ""}`.toLowerCase().includes(q),
    );
  }, [ulasan, query, bintang, toko]);

  const kolom = tampilkanToko ? ["Waktu", "Pembeli", "Toko", "Rating", "Ulasan"] : ["Waktu", "Pembeli", "Rating", "Ulasan"];

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <h2 className="text-lg font-semibold text-forest-950">Ulasan pembeli ({tampil.length})</h2>
        <div className="flex flex-wrap items-center gap-2">
          {tampilkanToko && <FilterSelect value={toko} onChange={setToko} options={daftarToko} label="Filter toko" />}
          <FilterSelect value={bintang} onChange={setBintang} options={FILTER_BINTANG} label="Filter bintang" />
          <SearchInput value={query} onChange={setQuery} placeholder="Cari pembeli atau isi ulasan..." className="w-64" />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-page text-xs text-muted">
            <tr>
              {kolom.map((h) => (
                <th key={h} className="px-5 py-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tampil.length === 0 && (
              <tr>
                <td colSpan={kolom.length} className="px-5 py-12 text-center text-muted">
                  {ulasan.length === 0 ? "Belum ada pembeli yang memberi rating." : "Tidak ada ulasan yang cocok."}
                </td>
              </tr>
            )}
            {tampil.map((u) => (
              <tr key={u.id} className="border-t border-line align-top">
                <td className="whitespace-nowrap px-5 py-3.5 text-xs text-muted">
                  {tanggalWaktu(u.diubahPada)}
                  {u.diubahPada !== u.dibuatPada && <p className="mt-0.5">(diubah)</p>}
                </td>
                <td className="px-5 py-3.5 text-xs">
                  <p className="font-semibold">{u.pembeli}</p>
                  {u.email && <p className="text-muted">{u.email}</p>}
                </td>
                {tampilkanToko && <td className="px-5 py-3.5 text-xs font-medium">{u.toko}</td>}
                <td className="whitespace-nowrap px-5 py-3.5">
                  <Stars value={u.rating} />
                  <p className="mt-1 text-xs text-muted">{u.rating} dari 5</p>
                </td>
                <td className="max-w-[420px] px-5 py-3.5 text-xs">
                  {u.komentar ? <p className="whitespace-pre-line text-forest-950">{u.komentar}</p> : <p className="italic text-muted">Tanpa komentar</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
