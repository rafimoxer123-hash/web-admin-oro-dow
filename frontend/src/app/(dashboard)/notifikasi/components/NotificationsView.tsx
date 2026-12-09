"use client";

import { CheckCheck } from "lucide-react";
import { Tabs } from "@/components/form";
import { Badge, PageHeader } from "@/components/ui";
import { useNotifications } from "@/hooks/useNotifications";
import type { Notifikasi } from "@/types";
import { OrderNotification } from "./OrderNotification";
import { SystemNotification } from "./SystemNotification";

export function NotificationsView({ initial }: { initial: Notifikasi[] }) {
  // Selama ada pesanan yang menunggu pembayaran, useNotifications memeriksa keadaannya berkala dan memuat ulang daftar
  // bila berubah, agar tombol Terima muncul begitu dibayar
  const { list, tab, setTab, unread, count, markAllRead, terima, tolak, selesaikan, pendingKode, error, adaMenungguBayar, pantauGagal } = useNotifications(initial);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title="Pusat Notifikasi & Informasi Pesanan" subtitle="Pantau pesanan terbaru dan informasi penting dari pengelola pasar." showDate={false} />
        {unread > 0 && (
          <Badge tone="green" className="mt-1 rounded-full px-3 py-1.5">
            {unread} belum dibaca
          </Badge>
        )}
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="rounded-lg bg-forest-100/60">
          <Tabs
            className="gap-5 border-b-0 px-4 [&_button]:border-b-0 [&_button]:py-2.5"
            value={tab}
            onChange={setTab}
            items={[
              { key: "Semua", label: `Semua ${count()}` },
              { key: "Pesanan Masuk", label: `Pesanan Masuk ${count("Pesanan Masuk")}` },
              { key: "Sistem", label: `Sistem ${count("Sistem")}` },
            ]}
          />
        </div>
        <button onClick={markAllRead} className="flex items-center gap-2 text-sm font-semibold text-forest-950 hover:underline">
          <CheckCheck size={16} /> Tandai semua dibaca
        </button>
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="space-y-4">
        {list.length === 0 && <p className="py-16 text-center text-sm text-muted">Belum ada notifikasi.</p>}
        {list.map((n) =>
          n.jenis === "Sistem" ? (
            <SystemNotification key={`s-${n.id}`} notif={n} />
          ) : (
            <OrderNotification key={n.kode} notif={n} onTerima={terima} onTolak={tolak} onSelesai={selesaikan} sibuk={pendingKode === n.kode} />
          ),
        )}
      </div>

      <div className="mt-6 flex justify-between text-xs text-muted">
        <span>Menampilkan {list.length} notifikasi terbaru</span>
        <span>
          {!adaMenungguBayar
            ? "Daftar pesanan diperbarui saat halaman dibuka"
            : pantauGagal
              ? "Status pembayaran belum bisa diperbarui. Dicoba lagi otomatis."
              : "Status pembayaran diperbarui otomatis"}
        </span>
      </div>
    </>
  );
}
