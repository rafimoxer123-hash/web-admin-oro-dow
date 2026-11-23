"use client";

import { useMemo, useState } from "react";
import { SearchInput } from "@/components/form";
import { Badge, Card } from "@/components/ui";
import { tanggalWaktu } from "@/lib/format";
import type { BarisAudit } from "@/types";

const kolom = ["Waktu", "Pelaku", "Aksi", "Objek", "Detail"];

/** "super_status_toko_aktif" → "super status toko aktif" agar mudah dibaca. */
const bacaAksi = (aksi: string) => aksi.replace(/_/g, " ");

const PERAN: Record<string, string> = { superadmin: "Super admin", admin: "Pengelola", pedagang: "Pedagang", pembeli: "Pembeli" };

export function AuditTable({ rows }: { rows: BarisAudit[] }) {
  const [query, setQuery] = useState("");
  const tampil = useMemo(() => {
    const q = query.toLowerCase();
    return rows.filter((r) => `${r.pelaku ?? ""} ${r.aksi} ${r.objek} ${r.detail ?? ""}`.toLowerCase().includes(q));
  }, [rows, query]);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <h2 className="text-lg font-semibold text-forest-950">Aktivitas terbaru ({tampil.length})</h2>
        <SearchInput value={query} onChange={setQuery} placeholder="Cari pelaku, aksi, objek..." className="w-64" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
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
                  Tidak ada aktivitas yang cocok.
                </td>
              </tr>
            )}
            {tampil.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="whitespace-nowrap px-5 py-3.5 text-xs text-muted">{tanggalWaktu(r.waktu)}</td>
                <td className="px-5 py-3.5 text-xs">
                  <p className="font-semibold">{r.pelaku ?? "—"}</p>
                  {r.peran && <p className="text-muted">{PERAN[r.peran] ?? r.peran}</p>}
                </td>
                <td className="px-5 py-3.5">
                  <Badge tone="gray" dot={false}>
                    {bacaAksi(r.aksi)}
                  </Badge>
                </td>
                <td className="px-5 py-3.5 text-xs text-muted">
                  {r.objek}
                  {r.objekId !== null && ` #${r.objekId}`}
                </td>
                <td className="px-5 py-3.5 text-xs text-muted">{r.detail ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
