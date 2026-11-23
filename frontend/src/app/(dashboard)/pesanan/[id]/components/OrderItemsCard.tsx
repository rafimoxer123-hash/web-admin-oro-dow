import { Badge, Card, type Tone } from "@/components/ui";
import { rupiah } from "@/lib/format";
import type { ItemPesanan, StatusPesanan } from "@/types";

const statusTone: Record<StatusPesanan, Tone> = { Baru: "gold", Diproses: "blue", Selesai: "green", Dibatalkan: "red" };

export function OrderItemsCard({ items, total, status }: { items: ItemPesanan[]; total: number; status: StatusPesanan }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between p-6">
        <h2 className="text-lg font-semibold text-forest-950">Item dipesan</h2>
        <Badge tone={statusTone[status]}>{status}</Badge>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="bg-page text-xs text-muted">
            <tr>
              <th className="px-6 py-3 font-medium">Menu</th>
              <th className="px-6 py-3 font-medium">Jumlah</th>
              <th className="px-6 py-3 font-medium">Harga</th>
              <th className="px-6 py-3 text-right font-medium">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.nama} className="border-t border-line">
                <td className="px-6 py-4 font-medium">{i.nama}</td>
                <td className="px-6 py-4">{i.qty}×</td>
                <td className="px-6 py-4 text-muted">{rupiah(i.harga)}</td>
                <td className="px-6 py-4 text-right font-semibold">{rupiah(i.qty * i.harga)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line bg-page">
              <td colSpan={3} className="px-6 py-4 text-sm font-semibold">
                Total pesanan
              </td>
              <td className="px-6 py-4 text-right text-base font-bold text-forest-950">{rupiah(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}
