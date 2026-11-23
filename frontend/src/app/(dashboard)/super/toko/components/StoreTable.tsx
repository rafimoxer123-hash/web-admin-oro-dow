"use client";

import Link from "next/link";
import { Ban, Clock, Store, UserCheck } from "lucide-react";
import { FilterSelect, SearchInput } from "@/components/form";
import { btn, Card, StatCard, StatusAkunBadge } from "@/components/ui";
import { FILTER_STATUS_TOKO, useSuperStores } from "@/hooks/useSuperStores";
import { rupiah, tanggalPendek } from "@/lib/format";
import type { TokoSuper } from "@/types";

const kolom = ["Toko", "Pemilik", "Terdaftar", "Produk · Pesanan", "Pendapatan", "Status", "Aksi"];

export function StoreTable({ stores }: { stores: TokoSuper[] }) {
  const { rows, query, setQuery, status, setStatus, ubahStatus, error, total, aktif, menunggu, ditangguhkan } = useSuperStores(stores);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Toko" value={String(total)} note="terdaftar di pasar" icon={Store} />
        <StatCard label="Aktif" value={String(aktif)} note="bisa berjualan" icon={UserCheck} />
        <StatCard label="Menunggu" value={String(menunggu)} note="belum diverifikasi" icon={Clock} tone="gold" noteClassName="text-muted" />
        <StatCard label="Ditangguhkan" value={String(ditangguhkan)} note="akses ditutup sementara" icon={Ban} tone="gold" noteClassName="text-muted" />
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 className="text-lg font-semibold text-forest-950">Semua toko</h2>
          <div className="flex gap-3">
            <SearchInput value={query} onChange={setQuery} placeholder="Cari toko, pemilik, email..." className="w-60" />
            <FilterSelect value={status} onChange={setStatus} options={FILTER_STATUS_TOKO} label="Filter status toko" />
          </div>
        </div>

        {error && (
          <p role="alert" className="mx-5 mb-4 rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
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
                    Tidak ada toko yang cocok.
                  </td>
                </tr>
              )}
              {rows.map((t) => (
                <tr key={t.id} className="border-t border-line">
                  <td className="px-5 py-4">
                    <Link href={`/super/toko/${t.id}`} className="font-semibold hover:underline">
                      {t.nama}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted">{t.lokasi}</p>
                  </td>
                  <td className="px-5 py-4 text-xs">
                    <p>{t.pemilik}</p>
                    <p className="mt-0.5 text-muted">{t.email ?? "-"}</p>
                  </td>
                  <td className="px-5 py-4 text-xs text-muted">{tanggalPendek(t.terdaftarPada)}</td>
                  <td className="px-5 py-4 text-xs text-muted">
                    {t.jumlahProduk} · {t.jumlahPesanan}
                  </td>
                  <td className="px-5 py-4 text-xs font-semibold">{rupiah(t.pendapatan)}</td>
                  <td className="px-5 py-4">
                    <StatusAkunBadge status={t.status} />
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex gap-2">
                      {t.status === "menunggu" && (
                        <button className={`${btn.primary} h-9 px-4 text-xs`} onClick={() => ubahStatus(t.id, "aktif")}>
                          Verifikasi
                        </button>
                      )}
                      {t.status === "aktif" && (
                        <button className={`${btn.outline} h-9 px-4 text-xs text-danger`} onClick={() => ubahStatus(t.id, "ditangguhkan")}>
                          Tangguhkan
                        </button>
                      )}
                      {t.status === "ditangguhkan" && (
                        <button className={`${btn.outline} h-9 px-4 text-xs`} onClick={() => ubahStatus(t.id, "aktif")}>
                          Aktifkan
                        </button>
                      )}
                      <Link href={`/super/toko/${t.id}`} className={`${btn.outline} h-9 px-4 text-xs`}>
                        Detail
                      </Link>
                    </div>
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
