"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FilterSelect, Pagination, SearchInput, Tabs } from "@/components/form";
import { Card } from "@/components/ui";
import { FILTER_KETERSEDIAAN, useProducts } from "@/hooks/useProducts";
import type { HalamanProduk } from "@/services/productService";
import type { KategoriProduk, Produk, StatistikProduk, TabProduk } from "@/types";
import { AddProductDialog } from "./AddProductDialog";
import { ProductCard } from "./ProductCard";
import { ProductFormDialog } from "./ProductFormDialog";

interface Props {
  initialPage: HalamanProduk;
  /** Jumlah produk per kategori pada seluruh etalase. */
  jumlahPerKategori: StatistikProduk["perKategori"];
}

export function MenuView({ initialPage, jumlahPerKategori }: Props) {
  const router = useRouter();
  const {
    rows, total, page, setPage, perPage, setPerPage, tab, setTab, query, setQuery,
    ketersediaan, setKetersediaan, setAktif, tambah, ubah, hapus, error, loading,
  } = useProducts(initialPage, () => router.refresh());
  const [diedit, setDiedit] = useState<Produk | null>(null);
  const tabs = Object.keys(jumlahPerKategori) as TabProduk[];
  const kategori = tabs.filter((k): k is KategoriProduk => k !== "Semua");

  return (
    <>
      <Card className="mt-6">
        <div className="flex flex-wrap items-center gap-3 p-5 pb-4">
          <SearchInput value={query} onChange={setQuery} placeholder="Cari nama menu atau produk..." className="w-full sm:max-w-sm" />
          <div className="flex flex-1 justify-end gap-3">
            <FilterSelect value={ketersediaan} onChange={setKetersediaan} options={FILTER_KETERSEDIAAN} label="Ketersediaan" />
            <AddProductDialog kategori={kategori} onSubmit={tambah} />
          </div>
        </div>
        <Tabs value={tab} onChange={setTab} items={tabs.map((k) => ({ key: k, label: `${k} (${jumlahPerKategori[k]})` }))} />
      </Card>

      <div className="mb-4 mt-6 flex items-center justify-between text-xs">
        <p className="text-sm font-semibold">Produk ditemukan · {total} item</p>
        <p className="text-muted">Urutkan: Terlaris ▾</p>
      </div>

      {loading && <p role="status" className="mb-3 text-xs text-muted">Memuat produk…</p>}
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {rows.map((p) => (
          <li key={p.id}>
            <ProductCard
              produk={p}
              onToggle={(aktif) => setAktif(p.id, aktif)}
              onEdit={() => setDiedit(p)}
              onDelete={() => hapus(p.id)}
            />
          </li>
        ))}
      </ul>
      {rows.length === 0 && <p className="py-16 text-center text-sm text-muted">Tidak ada produk yang cocok.</p>}

      <div className="mt-8">
        <Pagination total={total} perPage={perPage} page={page} onPageChange={setPage} onPerPageChange={setPerPage} />
      </div>
      <ProductFormDialog kategori={kategori} produk={diedit} open={diedit !== null} onClose={() => setDiedit(null)} onSubmit={(data) => ubah(diedit!.id, data)} />
    </>
  );
}