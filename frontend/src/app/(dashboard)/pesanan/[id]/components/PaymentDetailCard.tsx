import Link from "next/link";
import type { ReactNode } from "react";
import { Clock, Info, Receipt, TriangleAlert } from "lucide-react";
import { btn, Card } from "@/components/ui";
import { KategoriIcon } from "@/components/payment/KategoriIcon";
import { StatusBayarBadge } from "@/components/payment/StatusBayarBadge";
import { cx } from "@/lib/cn";
import { rupiah, tanggalWaktu } from "@/lib/format";
import { cariMetode, isCod, labelJenisBayar } from "@/lib/paymentMethods";
import { PESAN_PEMBAYARAN_GANDA, alasanRefund, menungguPembayaran } from "@/lib/pembayaran";
import type { Pesanan } from "@/types";

/** "3 Des 2026, 10.42 WIB" dari tanggal ISO; teks aslinya bila bukan tanggal yang valid. */
const waktuWib = (iso: string) => (Number.isNaN(new Date(iso).getTime()) ? iso : `${tanggalWaktu(iso)} WIB`);

export function PaymentDetailCard({ order }: { order: Pesanan }) {
  const info = cariMetode(order.metode);
  const bayar = order.pembayaran;
  const menunggu = menungguPembayaran(order);
  const refund = alasanRefund(order);

  return (
    <Card className="p-6">
      <div className="flex items-center gap-4">
        <span className="grid size-11 place-items-center rounded-xl bg-forest-50 text-forest-800">
          <Receipt size={20} />
        </span>
        <div>
          <h2 className="text-lg font-semibold text-forest-950">Rincian pembayaran</h2>
          <p className="mt-0.5 text-xs text-muted">Pembayaran dari pelanggan</p>
        </div>
      </div>

      <div className="mt-6 rounded-lg bg-page p-4">
        <p className="text-xs text-muted">Kategori pembayaran</p>
        <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
          {info && <KategoriIcon kategori={info.kategori} size={16} className="text-forest-800" />}
          {info?.kategori ?? "—"}
        </p>
        <p className="mt-4 text-xs text-muted">Metode</p>
        <p className="mt-1 text-sm font-semibold">{info?.metode.nama ?? order.metode}</p>
        {info && <p className="mt-1 text-xs text-muted">{info.metode.deskripsi}</p>}
      </div>

      <dl className="mt-5 space-y-4 text-sm">
        <Baris label="Status">
          <StatusBayarBadge pesanan={order} />
        </Baris>
        {/* Jenis bayar sudah tersimpan selagi menunggu (VA/QR dibuat saat pembeli membuka pembayaran): "Dibayar lewat" hanya bila lunas */}
        {bayar?.jenisBayar && <Baris label={bayar.status === "berhasil" ? "Dibayar lewat" : "Jenis pembayaran"}>{labelJenisBayar(bayar.jenisBayar)}</Baris>}
        {bayar?.referensi && (
          <Baris label={bayar.penyedia === "midtrans" ? "Order ID Midtrans" : "No. referensi"}>
            <span className="break-all">{bayar.referensi}</span>
          </Baris>
        )}
        {bayar?.dibayarPada && <Baris label="Waktu dibayar">{waktuWib(bayar.dibayarPada)}</Baris>}
        {menunggu && bayar?.kedaluwarsaPada && <Baris label="Batas bayar">{waktuWib(bayar.kedaluwarsaPada)}</Baris>}
        {isCod(order.metode) && <Baris label="Pembayaran">Dibayar tunai saat pesanan tiba</Baris>}
        <Baris label="Subtotal" className="border-t border-line pt-4">
          {rupiah(order.total)}
        </Baris>
        <Baris label="Ongkos kirim">{rupiah(order.ongkir)}</Baris>
        <div className="flex items-center justify-between gap-4 border-t border-line pt-4">
          <dt className="font-semibold">Total tagihan</dt>
          <dd className="text-xl font-bold text-forest-950">{rupiah(order.totalBayar)}</dd>
        </div>
      </dl>

      {refund === "setelah_batal" && (
        <div role="note" className="mt-5 flex gap-3 rounded-lg bg-danger-50 p-4 text-danger">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
          <div className="text-sm">
            <p className="font-semibold">Dana pembeli perlu dikembalikan</p>
            <p className="mt-1 text-xs leading-relaxed">Pembayaran masuk setelah pesanan dibatalkan. Hubungi admin pasar untuk pengembalian dana ke pembeli.</p>
          </div>
        </div>
      )}

      {/* Pembayaran kedua untuk pesanan yang masih berjalan: pesanan tetap lunas dan diproses seperti biasa */}
      {refund === "pembayaran_ganda" && (
        <div role="note" className="mt-5 flex gap-3 rounded-lg border border-gold-500/40 bg-gold-50 p-4">
          <Info size={18} className="mt-0.5 shrink-0 text-gold-600" aria-hidden />
          <div className="text-sm text-forest-950">
            <p className="font-semibold">Pembayaran ganda</p>
            <p className="mt-1 text-xs leading-relaxed">{PESAN_PEMBAYARAN_GANDA}</p>
          </div>
        </div>
      )}

      {menunggu && (
        <div role="note" className="mt-5 flex gap-3 rounded-lg border border-gold-500/40 bg-gold-50 p-4">
          <Clock size={18} className="mt-0.5 shrink-0 text-gold-600" aria-hidden />
          <div className="text-sm text-forest-950">
            <p className="font-semibold">Menunggu pembayaran pembeli</p>
            <p className="mt-1 text-xs leading-relaxed">
              Pesanan bisa diproses setelah status pembayaran Lunas.
              {bayar?.kedaluwarsaPada ? " Bila belum dibayar sampai batas bayar, pesanan dibatalkan otomatis." : ""} Status di halaman ini diperbarui otomatis.
            </p>
          </div>
        </div>
      )}

      {order.status === "Baru" && order.bisaDiproses && (
        <Link href="/pesanan" className={`${btn.primary} mt-6 w-full`}>
          Kembali & konfirmasi pesanan
        </Link>
      )}
    </Card>
  );
}

function Baris({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-start justify-between gap-4", className)}>
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-medium">{children}</dd>
    </div>
  );
}
