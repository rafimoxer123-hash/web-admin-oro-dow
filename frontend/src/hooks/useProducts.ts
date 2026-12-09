"use client";

import { useEffect, useRef, useState } from "react";
import type { HalamanProduk } from "@/services/productService";
import { productClient, type ProdukBaru } from "@/services/productClient";
import type { TabProduk } from "@/types";

export const FILTER_KETERSEDIAAN = ["Semua ketersediaan", "Aktif", "Nonaktif", "Stok habis"] as const;
export type FilterKetersediaan = (typeof FILTER_KETERSEDIAAN)[number];

/** @param onChanged dipanggil setelah perubahan tersimpan (mis. untuk menyegarkan kartu statistik) */
export function useProducts(initial: HalamanProduk, onChanged?: () => void) {
  const [items, setItems] = useState(initial.data);
  const [total, setTotal] = useState(initial.meta.total);
  const [page, setPage] = useState(initial.meta.page);
  const [perPage, setPerPage] = useState(initial.meta.limit);
  const [tab, setTab] = useState<TabProduk>("Semua");
  const [query, setQuery] = useState("");
  const [ketersediaan, setKetersediaan] = useState<FilterKetersediaan>("Semua ketersediaan");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const lewatiFetchAwal = useRef(true);

  useEffect(() => {
    if (lewatiFetchAwal.current) {
      lewatiFetchAwal.current = false;
      return;
    }

    let aktif = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      const result = await productClient.getPage({
        page,
        limit: perPage,
        query: query.trim(),
        kategori: tab,
        ketersediaan,
      });
      if (!aktif) return;
      if (result.ok) {
        setItems(result.halaman.data);
        setTotal(result.halaman.meta.total);
        if (result.halaman.meta.page !== page) setPage(result.halaman.meta.page);
      } else {
        setError(result.message);
      }
      setLoading(false);
    }, query ? 250 : 0);

    return () => {
      aktif = false;
      window.clearTimeout(timer);
    };
  }, [page, perPage, tab, query, ketersediaan, revision]);

  const ubahTab = (value: TabProduk) => {
    setTab(value);
    setPage(1);
  };
  const ubahQuery = (value: string) => {
    setQuery(value);
    setPage(1);
  };
  const ubahKetersediaan = (value: FilterKetersediaan) => {
    setKetersediaan(value);
    setPage(1);
  };
  const ubahPerPage = (value: number) => {
    setPerPage(value);
    setPage(1);
  };

  const tampilkanAktif = (id: number, aktif: boolean) => setItems((list) => list.map((p) => (p.id === id ? { ...p, aktif } : p)));

  /** Tampilan diperbarui dulu, dikembalikan bila backend menolak. */
  const setAktif = async (id: number, aktif: boolean) => {
    setError(null);
    tampilkanAktif(id, aktif);

    const result = await productClient.setAktif(id, aktif);
    if (!result.ok) {
      tampilkanAktif(id, !aktif);
      setError(result.message ?? "Gagal mengubah status produk.");
      return;
    }
    setRevision((n) => n + 1);
    onChanged?.();
  };

  /** Menambah produk; mengembalikan pesan galat bila gagal, null bila berhasil. */
  const tambah = async (data: ProdukBaru): Promise<string | null> => {
    const result = await productClient.create(data);
    if (!result.ok) return result.message;
    setTab("Semua");
    setPage(1);
    setRevision((n) => n + 1);
    onChanged?.();
    return null;
  };

  /** Menyimpan perubahan produk; mengembalikan pesan galat bila gagal, null bila berhasil. */
  const ubah = async (id: number, data: ProdukBaru): Promise<string | null> => {
    const result = await productClient.update(id, data);
    if (!result.ok) return result.message;
    setItems((list) => list.map((p) => (p.id === id ? result.produk : p)));
    setRevision((n) => n + 1);
    onChanged?.();
    return null;
  };

  /** Menghapus produk secara permanen. */
  const hapus = async (id: number) => {
    setError(null);
    const result = await productClient.remove(id);
    if (!result.ok) {
      setError(result.message ?? "Gagal menghapus produk.");
      return;
    }
    setItems((list) => list.filter((p) => p.id !== id));
    setTotal((t) => Math.max(0, t - 1));
    setRevision((n) => n + 1);
    onChanged?.();
  };

  return {
    rows: items, total, page, setPage, perPage, setPerPage: ubahPerPage, tab, setTab: ubahTab,
    query, setQuery: ubahQuery, ketersediaan, setKetersediaan: ubahKetersediaan,
    setAktif, tambah, ubah, hapus, error, loading,
  };
}