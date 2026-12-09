"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { Check, CircleCheck, CircleX, ExternalLink, MapPinned, Motorbike, PackageCheck, Phone, RefreshCw, Search, Store, UserRound, type LucideIcon } from "lucide-react";
import { Badge, btn } from "@/components/ui";
import { JEDA_PANTAU_KURIR_MS } from "@/hooks/useKurir";
import { cx } from "@/lib/cn";
import { rupiah } from "@/lib/format";
import { tautanTelepon, urlAman, waktuKurir } from "@/lib/kurir";
import type { PengirimanDto, TahapKurir } from "@/types";
import { CourierBrandMark } from "./CourierBrandMark";

const LANGKAH: { tahap: Exclude<TahapKurir, "gagal">; label: string; icon: LucideIcon }[] = [
  { tahap: "mencari", label: "Mencari kurir", icon: Search },
  { tahap: "menjemput", label: "Menjemput di lapak", icon: Store },
  { tahap: "mengantar", label: "Mengantar", icon: Motorbike },
  { tahap: "selesai", label: "Terkirim", icon: PackageCheck },
];

const TITIK_TAHAP: Record<TahapKurir, string> = {
  mencari: "bg-gold-500",
  menjemput: "bg-info",
  mengantar: "bg-info",
  selesai: "bg-forest-700",
  gagal: "bg-danger",
};

const tombolBatal =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-danger/30 bg-white px-4 py-2.5 text-sm font-semibold text-danger transition hover:bg-danger-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger";

interface Props {
  pengiriman: PengirimanDto;
  /** Bertambah setiap aksi pedagang berhasil (memesan/membatalkan): fokus pindah ke status terbaru. */
  fokus: number;
  menyegarkan: boolean;
  /** Galat pemantauan terakhir; data yang tampil tetap yang terakhir berhasil dimuat. */
  galatPantau: string | null;
  onPerbarui: () => void;
  onBatal: () => void;
  /** Tampil di bawah keterangan gagal, mis. tombol "Panggil kurir lagi". */
  aksiGagal?: ReactNode;
}

/** Status pengiriman kurir: tahap, kurir yang ditugaskan, ongkos, resi, tautan lacak, dan riwayat. */
export function CourierShipment({ pengiriman: p, fokus, menyegarkan, galatPantau, onPerbarui, onBatal, aksiGagal }: Props) {
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (fokus > 0) status.current?.focus();
  }, [fokus]);

  const posisi = LANGKAH.findIndex((l) => l.tahap === p.tahap);
  const riwayat = p.riwayat.slice().reverse();
  const linkLacak = urlAman(p.linkLacak);
  const fotoDriver = urlAman(p.driver?.foto);

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted">Status kurir</p>
          <p ref={status} tabIndex={-1} className="mt-1 flex items-center gap-2 text-lg font-semibold text-forest-950 outline-none">
            <span aria-hidden="true" className={cx("size-2.5 shrink-0 rounded-full", TITIK_TAHAP[p.tahap] ?? "bg-muted")} />
            {p.statusLabel}
          </p>
        </div>
        {p.simulasi && (
          <Badge tone="gold" dot={false}>
            Simulasi
          </Badge>
        )}
      </div>

      {p.tahap === "gagal" ? (
        <>
          <div className="mt-4 flex gap-3 rounded-lg bg-danger-50 p-4">
            <CircleX size={18} className="mt-0.5 shrink-0 text-danger" aria-hidden />
            <div className="text-sm">
              <p className="font-semibold text-danger">Pengantaran tidak berlanjut: {p.statusLabel}</p>
              <p className="mt-1 text-xs text-forest-950">
                {p.aktif ? "Kurir sedang membawa pesanan kembali ke lapak. Status tetap dipantau." : "Kurir ini sudah tidak menangani pesanan Anda."}
              </p>
            </div>
          </div>
          {aksiGagal}
        </>
      ) : (
        <ol aria-label="Tahap pengantaran" className="mt-4 grid grid-cols-4 gap-2">
          {LANGKAH.map((l, i) => {
            const lewat = i < posisi || p.tahap === "selesai";
            const sekarang = i === posisi && p.tahap !== "selesai";
            const Ikon = l.icon;
            return (
              <li key={l.tahap} aria-current={sekarang ? "step" : undefined} className="min-w-0">
                <span aria-hidden="true" className={cx("block h-1.5 rounded-full", lewat ? "bg-forest-700" : sekarang ? "bg-gold-500 motion-safe:animate-pulse" : "bg-line")} />
                <span className={cx("mt-2 flex items-start gap-1.5 text-xs leading-tight", lewat || sekarang ? "font-semibold text-forest-950" : "text-muted")}>
                  {lewat ? <Check size={14} className="shrink-0 text-forest-700" aria-hidden /> : <Ikon size={14} className="shrink-0" aria-hidden />}
                  <span>
                    {l.label}
                    <span className="sr-only">{lewat ? " (sudah)" : sekarang ? " (sedang berlangsung)" : " (belum)"}</span>
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {p.tahap === "selesai" && (
        <div className="mt-4 flex gap-3 rounded-lg bg-forest-50 p-4 text-sm text-forest-950">
          <CircleCheck size={18} className="mt-0.5 shrink-0 text-forest-700" aria-hidden />
          <p>
            Kurir sudah mengantar. Tandai pesanan Selesai jika sudah beres.{" "}
            <Link href="/pesanan" className="font-semibold text-forest-800 underline">
              Buka daftar pesanan
            </Link>
          </p>
        </div>
      )}

      {p.driver && (
        <div className="mt-5 flex flex-wrap items-center gap-4 rounded-lg border border-line p-4">
          {fotoDriver ? (
            // Foto kurir berasal dari layanan kurir (alamat luar yang dinamis), jadi memakai <img> biasa
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fotoDriver} alt={p.driver.nama ? `Foto kurir ${p.driver.nama}` : "Foto kurir"} referrerPolicy="no-referrer" className="size-12 shrink-0 rounded-full object-cover" />
          ) : (
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-page text-muted">
              <UserRound size={22} aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted">Kurir yang ditugaskan</p>
            <p className="font-semibold text-forest-950">{p.driver.nama ?? "Nama belum tersedia"}</p>
            {p.driver.plat && (
              <p className="mt-0.5 text-xs text-muted">
                Plat nomor <span className="font-semibold text-forest-950">{p.driver.plat}</span>
              </p>
            )}
          </div>
          {p.driver.telepon && (
            <a href={tautanTelepon(p.driver.telepon)} className={btn.outline}>
              <Phone size={14} aria-hidden />
              <span className="sr-only">Telepon kurir </span>
              {p.driver.telepon}
            </a>
          )}
        </div>
      )}

      <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted">Layanan</dt>
          <dd className="mt-1 flex items-center gap-2 font-semibold">
            <CourierBrandMark kurir={p.kurir} kecil /> {p.namaLayanan}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Ongkos kurir</dt>
          <dd className="mt-1 font-semibold">{rupiah(p.harga)}</dd>
          <dd className="mt-0.5 text-[11px] text-muted">{p.simulasi ? "Simulasi, saldo tidak dipotong" : "Dipotong dari saldo Biteship pasar"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">No. resi</dt>
          <dd className="mt-1 break-all font-semibold">{p.nomorResi ?? <span className="font-normal text-muted">Belum tersedia</span>}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Kurir dipesan</dt>
          <dd className="mt-1 font-semibold">{waktuKurir(p.dibuatPada)}</dd>
        </div>
      </dl>

      {(linkLacak || p.bisaDibatalkan) && (
        <div className="mt-5 flex flex-wrap gap-3">
          {linkLacak && (
            <a href={linkLacak} target="_blank" rel="noopener noreferrer" className={btn.soft}>
              <MapPinned size={14} aria-hidden /> Lacak di peta <ExternalLink size={12} aria-hidden />
              <span className="sr-only"> (membuka tab baru)</span>
            </a>
          )}
          {p.bisaDibatalkan && (
            <button type="button" onClick={onBatal} className={tombolBatal}>
              Batalkan kurir
            </button>
          )}
        </div>
      )}

      {riwayat.length > 0 && (
        <div className="mt-6 border-t border-line pt-5">
          <h3 className="text-sm font-semibold text-forest-950">Riwayat status</h3>
          <ol className="mt-3 space-y-3">
            {riwayat.map((r, i) => (
              <li key={`${r.status}-${r.waktu}-${i}`} className="flex gap-3 text-sm">
                <span aria-hidden="true" className={cx("mt-1.5 size-2 shrink-0 rounded-full", i === 0 ? "bg-forest-700" : "bg-line")} />
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <span className={cx("text-forest-950", i === 0 && "font-semibold")}>{r.statusLabel}</span>
                  <time dateTime={r.waktu} className="text-xs text-muted">
                    {waktuKurir(r.waktu)}
                  </time>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-muted">
        <p>
          {p.aktif ? `Diperbarui otomatis tiap ${JEDA_PANTAU_KURIR_MS / 1000} detik · ` : ""}Perubahan terakhir {waktuKurir(p.diperbaruiPada)}
        </p>
        <button type="button" onClick={onPerbarui} disabled={menyegarkan} className="inline-flex items-center gap-1.5 font-semibold text-forest-800 hover:underline disabled:opacity-60">
          <RefreshCw size={12} className={menyegarkan ? "motion-safe:animate-spin" : undefined} aria-hidden /> {menyegarkan ? "Memperbarui…" : "Perbarui"}
        </button>
      </div>
      {galatPantau && (
        <p role="status" className="mt-2 text-xs text-gold-600">
          Status belum bisa diperbarui: {galatPantau}
          {p.aktif ? " Dicoba lagi otomatis." : ""}
        </p>
      )}
    </div>
  );
}
