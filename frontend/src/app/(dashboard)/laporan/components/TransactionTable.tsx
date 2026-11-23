"use client";

import { useState } from "react";
import { FilterSelect, Pagination, SearchInput } from "@/components/form";
import { Badge, Card } from "@/components/ui";
import { MetodeLabel } from "@/components/payment/MetodeLabel";
import { useTransactions } from "@/hooks/useTransactions";
import { cx } from "@/lib/cn";
import { rupiah } from "@/lib/format";
import type { JenisTransaksi, PendapatanKategori, Transaksi } from "@/types";

const jenisOptions: JenisTransaksi[] = ["Semua jenis", "Pendapatan", "Pengeluaran"];
const RINGKAS: Record<string, string> = { "E-Wallet / Instant": "E-Wallet", "Transfer Bank (Virtual Account)": "Transfer Bank", "Tunai (COD)": "Tunai" };
const kolom = ["ID Transaksi", "Tanggal & waktu", "Keterangan", "Kategori", "Metode", "Jumlah", "Status"];

export function TransactionTable({ transactions, total, perKategori }: { transactions: Transaksi[]; total: number; perKategori: PendapatanKategori[] }) {
  const { rows, query, setQuery, jenis, setJenis } = useTransactions(transactions);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(8);
  const effectivePage = Math.min(page, Math.max(1, Math.ceil(rows.length / perPage)));
  const ditampilkan = rows.slice((effectivePage - 1) * perPage, effectivePage * perPage);

  return (
    <Card className="mt-6 overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 p-5">
        <div>
          <h2 className="text-lg font-semibold text-forest-950">Riwayat transaksi</h2>
          <p className="mt-1 text-xs text-muted">
            {perKategori.map((p) => `${RINGKAS[p.kategori] ?? p.kategori} ${rupiah(p.jumlah)}`).join(" · ")}
            {transactions.length < total && ` · Menampilkan ${transactions.length} transaksi terbaru dari ${total}`}
          </p>
        </div>
        <div className="flex gap-3">
          <SearchInput value={query} onChange={(value) => { setQuery(value); setPage(1); }} placeholder="Cari transaksi..." className="w-52" />
          <FilterSelect value={jenis} onChange={(value) => { setJenis(value); setPage(1); }} options={jenisOptions} label="Filter jenis transaksi" />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-205 text-left text-sm">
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
                  Tidak ada transaksi yang cocok.
                </td>
              </tr>
            )}
            {ditampilkan.map((t) => (
              <tr key={t.id} className="border-t border-line">
                <td className="px-5 py-4 font-semibold">{t.id}</td>
                <td className="px-5 py-4 text-xs text-muted">{t.waktu}</td>
                <td className="px-5 py-4 text-xs">{t.ket}</td>
                <td className="px-5 py-4 text-xs text-muted">{t.kategori}</td>
                <td className="px-5 py-4 text-xs">
                  <MetodeLabel metode={t.metode} />
                </td>
                <td className={cx("px-5 py-4 text-xs font-semibold", t.jumlah > 0 ? "text-forest-700" : "text-danger")}>
                  {t.jumlah > 0 ? "+ " : "− "}
                  {rupiah(Math.abs(t.jumlah))}
                </td>
                <td className="px-5 py-4">
                  <Badge tone="green">Tercatat</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="border-t border-line p-5">
        <Pagination total={rows.length} perPage={perPage} page={effectivePage} onPageChange={setPage} onPerPageChange={(size) => { setPerPage(size); setPage(1); }} />
      </div>
    </Card>
  );
}
