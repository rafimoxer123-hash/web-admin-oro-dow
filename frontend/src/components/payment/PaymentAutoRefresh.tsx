"use client";

import { useRouter } from "next/navigation";
import { usePantauBerkala } from "@/hooks/usePantauBerkala";

/**
 * Memuat ulang data halaman (router.refresh) tiap 15 detik selama `aktif`, yaitu selama pesanan online di halaman ini
 * belum dibayar, agar status pembayaran (mis. menjadi Lunas) dan tombol aksinya berubah tanpa memuat ulang halaman.
 * Dipakai di detail pesanan (backend juga memeriksa status ke Midtrans saat detail dibuka). Jeda saat tab
 * tersembunyi; terlihat lagi: langsung perbarui. Notifikasi memakai pemeriksaan yang lebih ringan (useNotifications).
 */
export function PaymentAutoRefresh({ aktif }: { aktif: boolean }) {
  const router = useRouter();
  usePantauBerkala(aktif, () => {
    router.refresh();
    return true;
  });
  return null;
}
