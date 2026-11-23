import Link from "next/link";
import { Suspense } from "react";
import { Bot, Clock, ScrollText, ShoppingBag, Store, Users, Wallet } from "lucide-react";
import { Card, PageHeader, StatCard } from "@/components/ui";
import { rupiah } from "@/lib/format";
import { superService } from "@/services/superService";
import { PageSkeleton } from "@/components/ui/PageSkeleton";

export const metadata = { title: "Ringkasan Pasar · Pasar Oro-Oro Dowo" };

async function RingkasanPasarIsi() {
  const d = await superService.getOverview();

  return (
    <div className="mx-auto max-w-[1160px]">
      <PageHeader title="Ringkasan Pasar" subtitle="Gambaran seluruh toko, pesanan, dan aktivitas di Pasar Oro-Oro Dowo." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Toko" value={String(d.toko.total)} note={`${d.toko.aktif} aktif · ${d.toko.ditangguhkan} ditangguhkan`} icon={Store} />
        <StatCard label="Menunggu Verifikasi" value={String(d.toko.menunggu)} note={d.toko.menunggu > 0 ? "perlu ditinjau" : "tidak ada antrean"} icon={Clock} tone="gold" noteClassName="text-muted" />
        <StatCard label="Total Pesanan" value={String(d.pesanan.total)} note={`${d.pesanan.selesai} sudah selesai`} icon={ShoppingBag} />
        <StatCard label="Total Pendapatan" value={rupiah(d.pesanan.pendapatan)} note="dari pesanan yang selesai" icon={Wallet} tone="gold" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-forest-950">Toko dengan pendapatan tertinggi</h2>
            <Link href="/super/toko" className="text-sm font-semibold text-forest-800 hover:underline">
              Lihat semua toko
            </Link>
          </div>
          {d.tokoTeratas.length === 0 && <p className="mt-6 text-sm text-muted">Belum ada toko.</p>}
          <ol className="mt-5 divide-y divide-line">
            {d.tokoTeratas.map((t, i) => (
              <li key={t.id} className="flex items-center gap-4 py-3.5">
                <span className="grid size-8 place-items-center rounded-lg bg-forest-50 text-sm font-bold text-forest-800">{i + 1}</span>
                <Link href={`/super/toko/${t.id}`} className="flex-1 text-sm font-semibold hover:underline">
                  {t.nama}
                </Link>
                <span className="text-xs text-muted">{t.pesananSelesai} pesanan</span>
                <span className="w-28 text-right text-sm font-semibold">{rupiah(t.pendapatan)}</span>
              </li>
            ))}
          </ol>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Users size={16} className="text-forest-800" /> Akun
            </p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Pedagang</dt>
                <dd className="font-semibold">{d.pengguna.pedagang}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Pembeli (aplikasi)</dt>
                <dd className="font-semibold">{d.pengguna.pembeli}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Pengelola pasar</dt>
                <dd className="font-semibold">{d.pengguna.admin}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Super admin</dt>
                <dd className="font-semibold">{d.pengguna.superadmin}</dd>
              </div>
            </dl>
          </Card>
          <Card className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Bot size={16} className="text-forest-800" /> Pemakaian AI (7 hari)
            </p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Insight keuangan</dt>
                <dd className="font-semibold">{d.ai.insight7Hari}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Pertanyaan asisten</dt>
                <dd className="font-semibold">{d.ai.asisten7Hari}</dd>
              </div>
            </dl>
          </Card>
          <Card className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <ScrollText size={16} className="text-forest-800" /> Etalase
            </p>
            <p className="mt-3 text-sm">
              <span className="font-semibold">{d.produk.aktif}</span> dari {d.produk.total} produk aktif · <span className="font-semibold">{d.audit24Jam}</span> aktivitas tercatat 24 jam terakhir.
            </p>
            <Link href="/super/audit" className="mt-3 inline-block text-sm font-semibold text-forest-800 hover:underline">
              Buka log audit
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}

// Data diambil dari backend (dinamis), jadi harus berada di dalam batas Suspense.
export default function RingkasanPasarPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RingkasanPasarIsi />
    </Suspense>
  );
}
