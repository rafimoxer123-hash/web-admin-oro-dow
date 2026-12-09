import Link from "next/link";
import { Badge, btn, Card } from "@/components/ui";
import { MenungguBayarButton } from "@/components/payment/MenungguBayarButton";
import { StatusBayarBadge } from "@/components/payment/StatusBayarBadge";
import { rupiah } from "@/lib/format";
import { menungguPembayaran } from "@/lib/pembayaran";
import type { Pesanan } from "@/types";

const kolom = ["ID Pesanan", "Pembeli", "Ringkasan item", "Total", "Waktu", "Pembayaran", "Status", "Aksi"];

export function RecentOrders({ orders }: { orders: Pesanan[] }) {
  return (
    <Card className="mt-6 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-forest-950">Pesanan masuk terbaru</h2>
          <Badge tone="gold">{orders.length} baru</Badge>
        </div>
        <Link href="/pesanan" className={btn.soft}>
          Lihat semua
        </Link>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px] text-left text-sm">
          <thead className="bg-page text-xs text-muted">
            <tr>
              {kolom.map((h) => (
                <th key={h} className="px-5 py-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-t border-line">
                <td className="px-5 py-5 font-semibold">{o.id}</td>
                <td className="px-5 py-5">{o.pembeli}</td>
                <td className="px-5 py-5 text-muted">{o.ringkas}</td>
                <td className="px-5 py-5 font-semibold">{rupiah(o.total)}</td>
                <td className="px-5 py-5 text-xs text-muted">{o.waktu}</td>
                <td className="px-5 py-5">
                  <StatusBayarBadge pesanan={o} />
                </td>
                <td className="px-5 py-5">
                  <Badge tone="gold">Baru</Badge>
                </td>
                <td className="px-5 py-5">
                  {/* Pesanan online yang belum dibayar belum bisa diterima */}
                  {menungguPembayaran(o) ? (
                    <MenungguBayarButton className="px-4 py-2" />
                  ) : (
                    <Link href="/pesanan" className={`${btn.primary} px-5 py-2`}>
                      Terima
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
