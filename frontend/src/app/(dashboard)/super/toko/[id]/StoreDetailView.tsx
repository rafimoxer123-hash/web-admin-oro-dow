"use client";

import { Package, ShoppingBag, Wallet } from "lucide-react";
import { Field } from "@/components/form";
import { Badge, btn, Card, StatCard, StatusAkunBadge } from "@/components/ui";
import { useStoreEditor } from "@/hooks/useStoreEditor";
import { rupiah, tanggalPendek, tanggalWaktu } from "@/lib/format";
import type { DetailTokoSuper } from "@/types";

export function StoreDetailView({ detail }: { detail: DetailTokoSuper }) {
  const { toko, errors, error, pesan, pending, simpan, ubahStatus } = useStoreEditor(detail.toko);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Produk" value={String(toko.jumlahProduk)} note="item di etalase" icon={Package} />
        <StatCard label="Pesanan" value={String(toko.jumlahPesanan)} note={toko.pesananTerakhir ? `terakhir ${tanggalPendek(toko.pesananTerakhir)}` : "belum ada pesanan"} icon={ShoppingBag} tone="gold" noteClassName="text-muted" />
        <StatCard label="Pendapatan" value={rupiah(toko.pendapatan)} note="dari pesanan selesai" icon={Wallet} />
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-forest-950">Data toko</h2>
          <form onSubmit={simpan} noValidate className="mt-5 space-y-5" key={`${toko.nama}-${toko.pemilik}`}>
            {error && (
              <p role="alert" className="rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
                {error}
              </p>
            )}
            {pesan && <p className="rounded-lg bg-forest-50 px-4 py-3 text-sm text-forest-800">{pesan}</p>}
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Nama toko" name="nama" defaultValue={toko.nama} error={errors.nama} />
              <Field label="Nama pemilik" name="pemilik" defaultValue={toko.pemilik} error={errors.pemilik} />
              <Field label="Nomor lapak" name="lokasi" defaultValue={toko.lokasi} error={errors.lokasi} />
              <Field label="Telepon" name="telepon" type="tel" defaultValue={toko.telepon ?? ""} error={errors.telepon} />
            </div>
            <p className="text-xs text-muted">
              Email pemilik: <span className="font-semibold text-forest-950">{toko.email ?? "-"}</span> · terdaftar {tanggalPendek(toko.terdaftarPada)}
            </p>
            <button type="submit" disabled={pending} className={btn.primary}>
              {pending ? "Menyimpan…" : "Simpan data toko"}
            </button>
          </form>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-forest-950">Status toko</h2>
          <div className="mt-4">
            <StatusAkunBadge status={toko.status} />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">Toko yang ditangguhkan tidak bisa masuk, dan tidak tampil kepada pembeli di aplikasi mobile.</p>
          <div className="mt-5 flex flex-col gap-2">
            {toko.status !== "aktif" && (
              <button type="button" className={btn.primary} onClick={() => ubahStatus("aktif")}>
                {toko.status === "menunggu" ? "Verifikasi toko" : "Aktifkan kembali"}
              </button>
            )}
            {toko.status !== "ditangguhkan" && (
              <button type="button" className={`${btn.outline} text-danger`} onClick={() => ubahStatus("ditangguhkan")}>
                Tangguhkan toko
              </button>
            )}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <h2 className="p-5 pb-3 text-lg font-semibold text-forest-950">Produk ({detail.produk.length})</h2>
          <ul className="divide-y divide-line">
            {detail.produk.length === 0 && <li className="px-5 pb-6 text-sm text-muted">Belum ada produk.</li>}
            {detail.produk.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                <div className="flex-1">
                  <p className="text-sm font-semibold">{p.nama}</p>
                  <p className="text-xs text-muted">
                    {p.kategori} · stok {p.stok}
                  </p>
                </div>
                <span className="text-sm font-semibold">{rupiah(p.harga)}</span>
                <Badge tone={p.aktif ? "green" : "gray"}>{p.aktif ? "Aktif" : "Nonaktif"}</Badge>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="overflow-hidden">
          <h2 className="p-5 pb-3 text-lg font-semibold text-forest-950">Pesanan terbaru</h2>
          <ul className="divide-y divide-line">
            {detail.pesananTerbaru.length === 0 && <li className="px-5 pb-6 text-sm text-muted">Belum ada pesanan.</li>}
            {detail.pesananTerbaru.map((o) => (
              <li key={o.kode} className="flex items-center gap-3 px-5 py-3">
                <div className="flex-1">
                  <p className="text-sm font-semibold">#{o.kode}</p>
                  <p className="text-xs text-muted">
                    {o.pembeli} · {tanggalWaktu(o.dibuatPada)}
                  </p>
                </div>
                <span className="text-sm font-semibold">{rupiah(o.total)}</span>
                <Badge tone={o.status === "Selesai" ? "green" : o.status === "Diproses" ? "blue" : o.status === "Dibatalkan" ? "red" : "gold"}>{o.status}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
