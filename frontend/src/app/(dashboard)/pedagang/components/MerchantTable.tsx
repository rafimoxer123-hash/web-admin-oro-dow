"use client";

import { Clock, Store, UserCheck } from "lucide-react";
import { FilterSelect, SearchInput } from "@/components/form";
import { Badge, btn, Card, StatCard } from "@/components/ui";
import { FILTER_STATUS, useMerchants } from "@/hooks/useMerchants";
import type { Pedagang } from "@/types";

const kolom = ["Toko", "Pemilik", "Kontak", "Terdaftar", "Produk · Pesanan", "Status", "Aksi"];

const tanggal = (iso: string) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

export function MerchantTable({ merchants }: { merchants: Pedagang[] }) {
  const { rows, query, setQuery, status, setStatus, ubahStatus, error, total, menunggu, aktif } = useMerchants(merchants);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Pedagang" value={String(total)} note="toko terdaftar di pasar" icon={Store} />
        <StatCard label="Menunggu Verifikasi" value={String(menunggu)} note={menunggu > 0 ? "perlu ditinjau pengelola" : "tidak ada antrean"} icon={Clock} tone="gold" noteClassName="text-muted" />
        <StatCard label="Pedagang Aktif" value={String(aktif)} note="sudah bisa masuk dan berjualan" icon={UserCheck} />
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-lg font-semibold text-forest-950">Pedagang terdaftar</h2>
            <p className="mt-1 text-xs text-muted">Verifikasi akun baru agar pedagang dapat masuk ke ruang pedagang.</p>
          </div>
          <div className="flex gap-3">
            <SearchInput value={query} onChange={setQuery} placeholder="Cari toko, pemilik, email..." className="w-60" />
            <FilterSelect value={status} onChange={setStatus} options={FILTER_STATUS} label="Filter status pedagang" />
          </div>
        </div>

        {error && (
          <p role="alert" className="mx-5 mb-4 rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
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
              {rows.length === 0 && (
                <tr>
                  <td colSpan={kolom.length} className="px-5 py-12 text-center text-muted">
                    Tidak ada pedagang yang cocok.
                  </td>
                </tr>
              )}
              {rows.map((p) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="px-5 py-4">
                    <p className="font-semibold">{p.toko}</p>
                    <p className="mt-0.5 text-xs text-muted">{p.lapak}</p>
                  </td>
                  <td className="px-5 py-4 text-xs">{p.pemilik}</td>
                  <td className="px-5 py-4 text-xs">
                    <p>{p.email ?? "-"}</p>
                    <p className="mt-0.5 text-muted">{p.telepon ?? "-"}</p>
                  </td>
                  <td className="px-5 py-4 text-xs text-muted">{tanggal(p.terdaftarPada)}</td>
                  <td className="px-5 py-4 text-xs text-muted">
                    {p.jumlahProduk} · {p.jumlahPesanan}
                  </td>
                  <td className="px-5 py-4">{p.status === "aktif" ? <Badge tone="green">Aktif</Badge> : p.status === "ditangguhkan" ? <Badge tone="red">Ditangguhkan</Badge> : <Badge tone="gold">Menunggu verifikasi</Badge>}</td>
                  <td className="px-5 py-4">
                    {p.status === "ditangguhkan" ? (
                      <span className="text-xs text-muted">Hubungi super admin</span>
                    ) : p.status === "menunggu" ? (
                      <button className={`${btn.primary} h-9 px-4 text-xs`} onClick={() => ubahStatus(p.id, "aktif")}>
                        Verifikasi
                      </button>
                    ) : (
                      <button className={`${btn.outline} h-9 px-4 text-xs`} onClick={() => ubahStatus(p.id, "menunggu")}>
                        Nonaktifkan
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
