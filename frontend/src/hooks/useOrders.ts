"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toPesanan } from "@/lib/mappers/order";
import type { HalamanPesanan } from "@/services/orderService";
import { orderClient } from "@/services/orderClient";
import type { FilterPesanan, StatusPesanan } from "@/types";

export const SEMUA_PEMBAYARAN = "Semua pembayaran";

export function useOrders(initial: HalamanPesanan) {
  const router = useRouter();
  const [orders, setOrders] = useState(initial.data);
  const [statusCounts, setStatusCounts] = useState(initial.counts);
  const [tanggalTersedia, setTanggalTersedia] = useState(initial.tanggalTersedia);
  const [total, setTotal] = useState(initial.meta.total);
  const [page, setPage] = useState(initial.meta.page);
  const [perPage, setPerPage] = useState(initial.meta.limit);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<FilterPesanan>("Semua");
  const [query, setQuery] = useState("");
  const [bayar, setBayar] = useState(SEMUA_PEMBAYARAN);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const lewatiFetchAwal = useRef(true);
  // "" = semua tanggal (bawaan, agar pesanan masuk dari hari-hari sebelumnya yang belum diproses tetap terlihat);
  // pilih "Hari ini" atau tanggal tertentu di kalender untuk mempersempit.
  const [tanggal, setTanggal] = useState("");

  const ditandai = useMemo(() => new Set(tanggalTersedia), [tanggalTersedia]);

  useEffect(() => {
    if (lewatiFetchAwal.current) {
      lewatiFetchAwal.current = false;
      return;
    }

    let aktif = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      const result = await orderClient.getPage({
        page,
        limit: perPage,
        status: filter,
        query: query.trim(),
        bayar,
        tanggal,
      });
      if (!aktif) return;
      if (result.ok) {
        setOrders(result.halaman.data.map(toPesanan));
        setStatusCounts(result.halaman.counts);
        setTanggalTersedia(result.halaman.tanggalTersedia);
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
  }, [page, perPage, filter, query, bayar, tanggal, revision]);

  const rows = orders;
  const counts = {
    semua: statusCounts.Baru + statusCounts.Diproses + statusCounts.Selesai + statusCounts.Dibatalkan,
    baru: statusCounts.Baru,
    diproses: statusCounts.Diproses,
    selesai: statusCounts.Selesai,
    dibatalkan: statusCounts.Dibatalkan,
  };
  const ubahFilter = (value: FilterPesanan) => {
    setFilter(value);
    setPage(1);
  };
  const ubahQuery = (value: string) => {
    setQuery(value);
    setPage(1);
  };
  const ubahBayar = (value: string) => {
    setBayar(value);
    setPage(1);
  };
  const ubahTanggal = (value: string) => {
    setTanggal(value);
    setPage(1);
  };
  const ubahPerPage = (value: number) => {
    setPerPage(value);
    setPage(1);
  };

  const setStatus = (id: string, status: StatusPesanan) => setOrders((list) => list.map((o) => (o.id === id ? { ...o, status } : o)));

  /** Baru → Diproses → Selesai. Tampilan diperbarui dulu, dikembalikan bila backend menolak. */
  const advance = async (id: string) => {
    const order = orders.find((o) => o.id === id);
    if (!order || order.status === "Selesai" || order.status === "Dibatalkan") return;

    const next: StatusPesanan = order.status === "Baru" ? "Diproses" : "Selesai";
    setError(null);
    setStatus(id, next);

    const result = await orderClient.updateStatus(id, next);
    if (!result.ok) {
      setStatus(id, order.status);
      setError(result.message ?? "Gagal mengubah status pesanan.");
    } else {
      router.refresh();
      setRevision((n) => n + 1);
    }
  };

  /** Menolak pesanan yang masih Baru (menjadi Dibatalkan; stok dikembalikan oleh backend). */
  const reject = async (id: string) => {
    const order = orders.find((o) => o.id === id);
    if (!order || order.status !== "Baru") return;
    setError(null);
    setStatus(id, "Dibatalkan");
    const result = await orderClient.updateStatus(id, "Dibatalkan");
    if (!result.ok) {
      setStatus(id, order.status);
      setError(result.message ?? "Gagal menolak pesanan.");
    } else {
      router.refresh();
      setRevision((n) => n + 1);
    }
  };

  return {
    orders, rows, counts, filter, setFilter: ubahFilter, query, setQuery: ubahQuery, bayar, setBayar: ubahBayar,
    tanggal, setTanggal: ubahTanggal, ditandai, page, setPage, perPage, setPerPage: ubahPerPage, total, loading,
    advance, reject, error,
  };
}
