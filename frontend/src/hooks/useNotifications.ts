"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { orderClient } from "@/services/orderClient";
import type { Notifikasi, NotifPesanan, StatusPesanan, TabNotifikasi } from "@/types";

export function useNotifications(initial: Notifikasi[]) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [initialSebelumnya, setInitialSebelumnya] = useState(initial);
  if (initial !== initialSebelumnya) {
    setInitialSebelumnya(initial);
    setItems(initial);
  }
  const [tab, setTab] = useState<TabNotifikasi>("Semua");
  const [pendingKode, setPendingKode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const unread = items.filter((n) => !n.dibaca).length;
  const list = items.filter((n) => tab === "Semua" || n.jenis === tab);
  const count = (jenis?: Notifikasi["jenis"]) => items.filter((n) => !jenis || n.jenis === jenis).length;
  const markAllRead = () => setItems((l) => l.map((n) => ({ ...n, dibaca: true })));

  const setStatus = (kode: string, status: StatusPesanan) =>
    setItems((l) => l.map((n) => (n.jenis === "Pesanan Masuk" && n.kode === kode ? { ...n, status, dibaca: true } : n)));

  /** Mengubah status pesanan di backend; tampilan diperbarui lebih dulu dan dikembalikan bila ditolak. */
  const ubah = async (notif: NotifPesanan, status: StatusPesanan) => {
    if (pendingKode) return;
    const sebelumnya = notif.status;
    setError(null);
    setPendingKode(notif.kode);
    setStatus(notif.kode, status);
    const res = await orderClient.updateStatus(notif.kode, status);
    setPendingKode(null);
    if (!res.ok) {
      setStatus(notif.kode, sebelumnya);
      setError(res.message ?? "Gagal mengubah status pesanan.");
    } else {
      router.refresh(); // angka di menu Pesanan ikut diperbarui
    }
  };

  const terima = (n: NotifPesanan) => ubah(n, "Diproses");
  const tolak = (n: NotifPesanan) => ubah(n, "Dibatalkan");
  const selesaikan = (n: NotifPesanan) => ubah(n, "Selesai");

  return { list, tab, setTab, unread, count, markAllRead, terima, tolak, selesaikan, pendingKode, error };
}
