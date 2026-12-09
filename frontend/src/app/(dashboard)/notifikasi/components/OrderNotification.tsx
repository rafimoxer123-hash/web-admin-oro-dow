import Link from "next/link";
import { ArrowRight, Check, CircleCheck, CircleX, Clock, Info, ShoppingBag } from "lucide-react";
import { Badge, btn, Card, type Tone } from "@/components/ui";
import { MenungguBayarButton } from "@/components/payment/MenungguBayarButton";
import { StatusBayarBadge } from "@/components/payment/StatusBayarBadge";
import { cx } from "@/lib/cn";
import { rupiah } from "@/lib/format";
import { PESAN_PEMBAYARAN_GANDA, alasanRefund, menungguPembayaran, sudahDibayarOnline } from "@/lib/pembayaran";
import type { NotifPesanan } from "@/types";

const STATUS: Record<NotifPesanan["status"], { label: string; tone: Tone; pesan: string }> = {
  Baru: { label: "Menunggu Konfirmasi", tone: "gold", pesan: "Konfirmasi pesanan agar pelanggan segera mendapat kepastian." },
  Diproses: { label: "Sedang Diproses", tone: "blue", pesan: "Pesanan sedang disiapkan. Tandai selesai setelah diterima pelanggan." },
  Selesai: { label: "Selesai", tone: "green", pesan: "Pesanan sudah diterima pelanggan. Terima kasih!" },
  Dibatalkan: { label: "Dibatalkan", tone: "red", pesan: "Pesanan ini dibatalkan dan stok produk sudah dikembalikan." },
};

/** Label status pesanan online Baru yang belum dibayar (toko belum bisa mengonfirmasinya), sama dengan aplikasi pembeli. */
const MENUNGGU_BAYAR: { label: string; tone: Tone } = { label: "Menunggu Pembayaran", tone: "gold" };

/** Pesan di kaki kartu: keadaan pembayaran pesanan online lebih dulu, selain itu pesan status pesanan. */
function pesanKartu(n: NotifPesanan) {
  const refund = alasanRefund(n);
  if (refund === "setelah_batal") return "Pembayaran masuk setelah pesanan dibatalkan. Hubungi admin pasar untuk pengembalian dana pembeli.";
  // Pesanan tetap berjalan (sudah lunas); hanya kelebihan dananya yang dikembalikan
  if (refund === "pembayaran_ganda") return PESAN_PEMBAYARAN_GANDA;
  if (menungguPembayaran(n)) return "Menunggu pembeli menyelesaikan pembayaran. Pesanan bisa diproses setelah lunas.";
  if (n.status === "Baru" && sudahDibayarOnline(n)) return "Pembeli sudah membayar. Terima pesanan; pembatalan hanya lewat admin pasar.";
  if (n.status === "Dibatalkan" && n.pembayaran?.status === "kedaluwarsa") return "Batas bayar terlewati: pesanan dibatalkan otomatis dan stok produk sudah dikembalikan.";
  return STATUS[n.status].pesan;
}

interface Props {
  notif: NotifPesanan;
  onTerima: (n: NotifPesanan) => void;
  onTolak: (n: NotifPesanan) => void;
  onSelesai: (n: NotifPesanan) => void;
  /** True selama permintaan ke server berjalan (tombol dimatikan) */
  sibuk: boolean;
}

export function OrderNotification({ notif: n, onTerima, onTolak, onSelesai, sibuk }: Props) {
  // Pesanan online: belum dibayar → belum bisa diproses; sudah dibayar → tidak bisa ditolak toko
  const menungguBayar = menungguPembayaran(n);
  const bisaDitolak = !sudahDibayarOnline(n);
  // Pesanan online Baru yang belum dibayar belum bisa dikonfirmasi: jangan tampilkan "Menunggu Konfirmasi"
  const s = n.status === "Baru" && menungguBayar ? MENUNGGU_BAYAR : STATUS[n.status];
  const ikon = n.status === "Baru" ? ShoppingBag : n.status === "Dibatalkan" ? CircleX : CircleCheck;
  const Ikon = ikon;
  const StatusIkon = n.status === "Selesai" ? Check : n.status === "Dibatalkan" ? CircleX : Clock;

  return (
    <Card className={cx("p-6", !n.dibaca && "border-forest-700/40")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-sm font-semibold">
          <Ikon size={18} />
          {n.judul}
          {n.badge && (
            <Badge tone="green" dot={false}>
              {n.badge}
            </Badge>
          )}
        </div>
        <span className="flex items-center gap-2 text-xs text-muted">
          {n.waktu} {!n.dibaca && <span className="size-2 rounded-full bg-forest-900" />}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        <span className="grid size-22 shrink-0 place-items-center rounded-lg bg-forest-50 text-forest-800">
          <ShoppingBag size={32} />
        </span>
        <div className="min-w-48 flex-1">
          <h2 className="text-xl font-semibold text-forest-950">{n.menu}</h2>
          <p className="mt-2 text-xs text-muted">
            Dipesan oleh <b className="text-ink">{n.pemesan}</b> · {n.kode}
          </p>
          <p className="mt-2 text-xs text-muted">
            {n.porsi} porsi · {n.alamat ? `Diantar ke ${n.alamat}` : "Ambil di warung"}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-muted">Total pesanan</p>
          <p className="mt-1 text-2xl font-semibold">{rupiah(n.total)}</p>
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <StatusBayarBadge pesanan={n} className="rounded-full px-3" />
            <Badge tone={s.tone} dot={false} className="rounded-full px-3">
              <StatusIkon size={12} /> {s.label}
            </Badge>
          </div>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-xs text-muted">
        <span className="flex items-center gap-2">
          <Info size={14} /> {pesanKartu(n)}
        </span>
        {n.status === "Baru" ? (
          <div className="flex gap-3">
            {bisaDitolak && (
              <button type="button" disabled={sibuk} onClick={() => onTolak(n)} className={btn.outline}>
                Tolak Pesanan
              </button>
            )}
            {menungguBayar ? (
              <MenungguBayarButton />
            ) : (
              <button type="button" disabled={sibuk} onClick={() => onTerima(n)} className={btn.primary}>
                <Check size={14} /> {sibuk ? "Memproses…" : "Terima Pesanan"}
              </button>
            )}
          </div>
        ) : n.status === "Diproses" ? (
          <div className="flex gap-3">
            <Link href={`/pesanan/${n.kode.slice(1)}`} className={btn.outline}>
              Lihat detail
            </Link>
            {menungguBayar ? (
              <MenungguBayarButton />
            ) : (
              <button type="button" disabled={sibuk} onClick={() => onSelesai(n)} className={btn.soft}>
                <Check size={14} /> Tandai Selesai
              </button>
            )}
          </div>
        ) : (
          <Link href={`/pesanan/${n.kode.slice(1)}`} className="flex items-center gap-2 text-sm font-semibold text-forest-950">
            Lihat detail pesanan <ArrowRight size={14} />
          </Link>
        )}
      </div>
    </Card>
  );
}
