"use client";

import { Download } from "lucide-react";
import { DatePicker, FilterSelect, Pagination, SearchInput, Tabs } from "@/components/form";
import { btn, Card } from "@/components/ui";
import { SEMUA_PEMBAYARAN, useOrders } from "@/hooks/useOrders";
import { semuaKategoriBayar } from "@/lib/paymentMethods";
import { OrderSummaryCards } from "./OrderSummaryCards";
import { OrdersTable } from "./OrdersTable";

export function OrdersView({ initialPage }: { initialPage: Parameters<typeof useOrders>[0] }) {
  const {
    rows, counts, filter, setFilter, query, setQuery, bayar, setBayar, tanggal, setTanggal, ditandai,
    page, setPage, perPage, setPerPage, total, loading, advance, reject, error, sedangDikirim, pantauGagal,
  } = useOrders(initialPage);

  return (
    <>
      <OrderSummaryCards baru={counts.baru} diproses={counts.diproses} selesai={counts.selesai} />

      <Card className="mt-6">
        <Tabs
          value={filter}
          onChange={setFilter}
          items={[
            { key: "Semua", label: `Semua (${counts.semua})` },
            { key: "Baru", label: `Baru/Menunggu (${counts.baru})` },
            { key: "Diproses", label: `Diproses (${counts.diproses})` },
            { key: "Selesai", label: `Selesai (${counts.selesai})` },
            { key: "Dibatalkan", label: `Dibatalkan (${counts.dibatalkan})` },
          ]}
        />

        <div className="flex flex-wrap items-center gap-3 p-5">
          <SearchInput value={query} onChange={setQuery} placeholder="Cari ID pesanan atau nama pembeli..." className="w-full sm:w-80" />
          <div className="flex flex-1 flex-wrap justify-end gap-3">
            <DatePicker value={tanggal} onChange={setTanggal} ditandai={ditandai} label="Pilih tanggal pesanan" />
            {tanggal !== "" && (
              <button type="button" onClick={() => setTanggal("")} className={`${btn.outline} text-xs`}>
                Lihat semua tanggal
              </button>
            )}
            <FilterSelect value={bayar} onChange={setBayar} options={[SEMUA_PEMBAYARAN, ...semuaKategoriBayar]} label="Filter metode pembayaran" />
            <button className={btn.soft}>
              <Download size={14} /> Ekspor
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="mx-5 mb-4 rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        {loading && <p role="status" className="px-5 pb-3 text-xs text-muted">Memuat pesanan…</p>}
        {/* Pemantauan berkala gagal (mis. server tidak terjangkau): daftar mungkin belum menampilkan pesanan terbaru */}
        {!loading && pantauGagal && (
          <p role="status" className="px-5 pb-3 text-xs text-muted">
            Daftar pesanan belum bisa diperbarui. Dicoba lagi otomatis.
          </p>
        )}
        <OrdersTable rows={rows} sibuk={sedangDikirim} onAdvance={advance} onReject={reject} />

        <div className="border-t border-line p-5">
          <Pagination total={total} perPage={perPage} page={page} onPageChange={setPage} onPerPageChange={setPerPage} />
        </div>
      </Card>
    </>
  );
}
