import Link from "next/link";
import { Receipt } from "lucide-react";
import { Badge, btn, Card } from "@/components/ui";
import { KategoriIcon } from "@/components/payment/KategoriIcon";
import { rupiah } from "@/lib/format";
import { nomorReferensi } from "@/lib/orders";
import { cariMetode } from "@/lib/paymentMethods";
import type { Pesanan } from "@/types";

export function PaymentDetailCard({ order, total }: { order: Pesanan; total: number }) {
  const info = cariMetode(order.metode);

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
        <div className="flex items-start justify-between gap-4">
          <dt className="text-muted">Status</dt>
          <dd>
            <Badge tone={order.lunas ? "green" : "gold"}>{order.lunas ? "Lunas" : "Belum dibayar"}</Badge>
          </dd>
        </div>
        <div className="flex items-start justify-between gap-4">
          <dt className="text-muted">No. referensi</dt>
          <dd className="text-right font-medium">{nomorReferensi(order.metode, order.id)}</dd>
        </div>
        <div className="flex items-start justify-between gap-4">
          <dt className="text-muted">{order.lunas ? "Waktu dibayar" : "Pembayaran"}</dt>
          <dd className="text-right font-medium">{order.lunas ? `${order.waktu} · ${order.tanggal}` : "Dibayar tunai saat pesanan tiba"}</dd>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-line pt-4">
          <dt className="font-semibold">Total tagihan</dt>
          <dd className="text-xl font-bold text-forest-950">{rupiah(total)}</dd>
        </div>
      </dl>

      {!order.lunas && (
        <Link href="/pesanan" className={`${btn.primary} mt-6 w-full`}>
          Kembali & konfirmasi pesanan
        </Link>
      )}
    </Card>
  );
}
