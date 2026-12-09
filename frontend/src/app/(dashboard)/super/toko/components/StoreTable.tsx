"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, ChevronLeft, ChevronRight, Clock, Store, UserCheck } from "lucide-react";
import { FilterSelect, SearchInput } from "@/components/form";
import { btn, Card, StatCard, StatusAkunBadge } from "@/components/ui";
import { FILTER_STATUS_TOKO, useSuperStores } from "@/hooks/useSuperStores";
import { rupiah, tanggalPendek } from "@/lib/format";
import type { TokoSuper } from "@/types";

const kolom = ["Toko", "Pemilik", "Terdaftar", "Produk · Pesanan", "Pendapatan", "Status", "Aksi"];

export function StoreTable({ stores }: { stores: TokoSuper[] }) {
  const {
    rows,
    query,
    setQuery,
    status,
    setStatus,
    ubahStatus,
    error,
    total,
    aktif,
    menunggu,
    ditangguhkan,
  } = useSuperStores(stores);

  // State pagination
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const totalPages = Math.max(1, Math.ceil(rows.length / perPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * perPage;
  const paginatedRows = rows.slice(startIdx, startIdx + perPage);

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1)
    .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
    .reduce<(number | "...")[]>((acc, p, idx, arr) => {
      if (idx > 0 && p - arr[idx - 1] > 1) {
        acc.push("...");
      }
      acc.push(p);
      return acc;
    }, []);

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
          <h2 className="text-lg font-semibold text-forest-950">
            Semua toko ({rows.length})
          </h2>
          <div className="flex flex-wrap gap-3">
            <SearchInput
              value={query}
              onChange={(val) => {
                setQuery(val);
                setPage(1);
              }}
              placeholder="Cari toko, pemilik, email..."
              className="w-60"
            />
            <FilterSelect
              value={status}
              onChange={(val) => {
                setStatus(val);
                setPage(1);
              }}
              options={FILTER_STATUS_TOKO}
              label="Filter status toko"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="mx-5 mb-4 rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-240 text-left text-sm">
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
              {paginatedRows.length === 0 && (
                <tr>
                  <td colSpan={kolom.length} className="px-5 py-12 text-center text-muted">
                    Tidak ada toko yang cocok.
                  </td>
                </tr>
              )}
              {paginatedRows.map((t) => (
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

        {rows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-page/50 px-5 py-3.5 text-xs">
            <div className="flex items-center gap-3 text-muted">
              <span>
                Menampilkan{" "}
                <strong className="font-semibold text-forest-950">
                  {startIdx + 1}
                </strong>
                –
                <strong className="font-semibold text-forest-950">
                  {Math.min(startIdx + perPage, rows.length)}
                </strong>{" "}
                dari{" "}
                <strong className="font-semibold text-forest-950">
                  {rows.length}
                </strong>{" "}
                toko
              </span>
              <select
                value={perPage}
                onChange={(e) => {
                  setPerPage(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Jumlah baris per halaman"
                className="h-8 rounded-lg border border-line bg-white px-2 text-xs text-forest-950 outline-none focus:border-forest-700"
              >
                <option value={10}>10 / hal</option>
                <option value={20}>20 / hal</option>
                <option value={50}>50 / hal</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className={`${btn.outline} h-8 px-2.5 text-xs disabled:pointer-events-none disabled:opacity-40`}
              >
                <ChevronLeft size={14} /> Sebelumnya
              </button>

              {pageNumbers.map((p, idx) =>
                p === "..." ? (
                  <span
                    key={`dots-${idx}`}
                    className="px-1.5 text-xs text-muted"
                  >
                    ...
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p)}
                    className={`h-8 min-w-8 rounded-lg px-2.5 text-xs font-semibold transition ${safePage === p
                        ? "bg-forest-950 text-white"
                        : `${btn.outline} h-8`
                      }`}
                  >
                    {p}
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className={`${btn.outline} h-8 px-2.5 text-xs disabled:pointer-events-none disabled:opacity-40`}
              >
                Berikutnya <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </Card>
    </>
  );
}