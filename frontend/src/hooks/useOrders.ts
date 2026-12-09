"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePantauBerkala } from "@/hooks/usePantauBerkala";
import { toPesanan } from "@/lib/mappers/order";
import { PESAN_BELUM_DIBAYAR, PESAN_SUDAH_DIBAYAR, menungguPembayaran, sudahDibayarOnline } from "@/lib/pembayaran";
import type { HalamanPesanan } from "@/services/orderService";
import { orderClient, type HalamanPesanan as HalamanPesananDto } from "@/services/orderClient";
import type { FilterPesanan, Pesanan, StatusPesanan } from "@/types";

export const SEMUA_PEMBAYARAN = "Semua pembayaran";

/** Jeda pemantauan daftar pesanan (pesanan baru, status bayar dari Midtrans) selama tab terlihat; lebih lama setelah gagal. */
export const JEDA_PANTAU_PESANAN_MS = 20_000;

type OpsiHalaman = Parameters<typeof orderClient.getPage>[0];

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
  const lewatiFetchAwal = useRef(true);
  // "" = semua tanggal (bawaan, agar pesanan masuk dari hari-hari sebelumnya yang belum diproses tetap terlihat);
  // pilih "Hari ini" atau tanggal tertentu di kalender untuk mempersempit.
  const [tanggal, setTanggal] = useState("");
  // Nomor permintaan terakhir (muat, pantau, atau aksi ubah status): hasil yang lebih lama diabaikan
  // agar tidak menimpa filter terbaru atau perubahan status yang sedang dikirim (pola useKurir).
  const urutan = useRef(0);
  // Aksi ubah status yang belum selesai; selama ada, hasil muat/pantau tidak diterapkan.
  const aksiBerjalan = useRef(0);
  // Id pesanan yang perubahan statusnya sedang dikirim: klik berikutnya pada pesanan itu diabaikan dan tombolnya
  // dimatikan. Tanpa ini klik ganda pada Terima juga mengirim Selesai, karena tombol yang sama langsung berganti
  // menjadi Selesai (tampilan diperbarui lebih dulu). Ref untuk pemeriksaan saat diklik, state untuk tampilan.
  const dikirim = useRef(new Set<string>());
  const [sedangDikirim, setSedangDikirim] = useState<ReadonlySet<string>>(() => new Set());
  // Filter terkini untuk pemantauan dan pemuatan ulang setelah aksi (aksi bisa selesai setelah filter diganti).
  const opsiTerkini = useRef<OpsiHalaman>({ page, limit: perPage, status: filter, query: query.trim(), bayar, tanggal });

  const ditandai = useMemo(() => new Set(tanggalTersedia), [tanggalTersedia]);

  useEffect(() => {
    opsiTerkini.current = { page, limit: perPage, status: filter, query: query.trim(), bayar, tanggal };
  }, [page, perPage, filter, query, bayar, tanggal]);

  const terapkan = useCallback((halaman: HalamanPesananDto) => {
    setOrders(halaman.data.map(toPesanan));
    setStatusCounts(halaman.counts);
    setTanggalTersedia(halaman.tanggalTersedia);
    setTotal(halaman.meta.total);
    setPage(halaman.meta.page);
  }, []);

  useEffect(() => {
    if (lewatiFetchAwal.current) {
      lewatiFetchAwal.current = false;
      return;
    }

    let aktif = true;
    const timer = window.setTimeout(async () => {
      const nomor = ++urutan.current;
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
      setLoading(false);
      // Sudah ada permintaan/aksi yang lebih baru: hasil ini usang, data terbaru diterapkan oleh permintaan itu
      if (nomor !== urutan.current || aksiBerjalan.current > 0) return;
      if (result.ok) terapkan(result.halaman);
      else {
        setError(result.message);
        // Sesi berakhir: muat ulang agar server mengarahkan ke login
        if (result.status === 401) router.refresh();
      }
    }, query ? 250 : 0);

    return () => {
      aktif = false;
      window.clearTimeout(timer);
    };
  }, [page, perPage, filter, query, bayar, tanggal, terapkan, router]);

  /**
   * Memuat ulang halaman yang sedang tampil tanpa indikator memuat. Galatnya tidak ditampilkan di atas tabel; pemantauan
   * mencoba lagi dengan jeda yang diperpanjang. Sesi berakhir (401, mis. keluar di perangkat lain atau token kedaluwarsa):
   * halaman dimuat ulang agar server mengarahkan ke login, bukan terus memantau tanpa hasil.
   * @returns false bila gagal
   */
  const segarkan = useCallback(async () => {
    if (aksiBerjalan.current > 0) return true;
    const nomor = ++urutan.current;
    const result = await orderClient.getPage(opsiTerkini.current);
    if (!result.ok) {
      if (result.status === 401) router.refresh();
      return false;
    }
    if (nomor === urutan.current && aksiBerjalan.current === 0) terapkan(result.halaman);
    return true;
  }, [router, terapkan]);

  // Pemantauan berkala selama tab terlihat, agar status bayar (mis. menjadi Lunas) dan pesanan baru muncul tanpa
  // memuat ulang halaman. Tab disembunyikan: jeda. Terlihat lagi: langsung perbarui lalu lanjut memantau.
  // Gagal (mis. 429 atau server mati): jeda diperpanjang sampai berhasil lagi, dan keterangannya tampil di tabel.
  const pantauGagal = usePantauBerkala(true, segarkan, JEDA_PANTAU_PESANAN_MS);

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

  /**
   * Mengirim perubahan status: tampilan diperbarui dulu, dikembalikan bila backend menolak (pesannya ditampilkan).
   * Selama dikirim, hasil muat/pantau diabaikan dan aksi lain pada pesanan ini ditolak; setelahnya daftar dimuat ulang
   * agar sama dengan keadaan server.
   */
  const kirimStatus = async (order: Pesanan, status: StatusPesanan, pesanGagal: string) => {
    dikirim.current.add(order.id);
    setSedangDikirim(new Set(dikirim.current));
    setError(null);
    urutan.current++;
    aksiBerjalan.current++;
    setStatus(order.id, status);

    const result = await orderClient.updateStatus(order.id, status);
    aksiBerjalan.current--;
    dikirim.current.delete(order.id);
    setSedangDikirim(new Set(dikirim.current));
    if (!result.ok) {
      setStatus(order.id, order.status);
      setError(result.message ?? pesanGagal);
    } else {
      router.refresh();
    }
    void segarkan();
  };

  /** Baru → Diproses → Selesai. Pesanan online yang belum dibayar berhenti di sini (backend tetap penentunya). */
  const advance = async (id: string) => {
    // Perubahan sebelumnya masih dikirim (mis. klik kedua dari klik ganda pada Terima): abaikan
    if (dikirim.current.has(id)) return;
    const order = orders.find((o) => o.id === id);
    if (!order || order.status === "Selesai" || order.status === "Dibatalkan") return;
    if (menungguPembayaran(order)) {
      setError(PESAN_BELUM_DIBAYAR);
      return;
    }

    const next: StatusPesanan = order.status === "Baru" ? "Diproses" : "Selesai";
    await kirimStatus(order, next, "Gagal mengubah status pesanan.");
  };

  /** Menolak pesanan yang masih Baru (menjadi Dibatalkan; backend mengembalikan stok dan membatalkan tagihan yang menunggu). */
  const reject = async (id: string) => {
    if (dikirim.current.has(id)) return;
    const order = orders.find((o) => o.id === id);
    if (!order || order.status !== "Baru") return;
    if (sudahDibayarOnline(order)) {
      setError(PESAN_SUDAH_DIBAYAR);
      return;
    }
    await kirimStatus(order, "Dibatalkan", "Gagal menolak pesanan.");
  };

  return {
    orders, rows, counts, filter, setFilter: ubahFilter, query, setQuery: ubahQuery, bayar, setBayar: ubahBayar,
    tanggal, setTanggal: ubahTanggal, ditandai, page, setPage, perPage, setPerPage: ubahPerPage, total, loading,
    advance, reject, error, sedangDikirim, pantauGagal,
  };
}
