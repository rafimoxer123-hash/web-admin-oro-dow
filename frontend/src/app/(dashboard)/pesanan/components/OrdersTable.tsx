import Link from "next/link";
import { Badge, btn, type Tone } from "@/components/ui";
import { MetodeLabel } from "@/components/payment/MetodeLabel";
import { cx } from "@/lib/cn";
import { rupiah } from "@/lib/format";
import type { Pesanan, StatusPesanan } from "@/types";

const statusTone: Record<StatusPesanan, Tone> = { Baru: "gold", Diproses: "blue", Selesai: "green", Dibatalkan: "red" };
const kolom = ["ID Pesanan", "Nama Pembeli", "Daftar Item Dipesan", "Total", "Waktu Masuk", "Pembayaran", "Status", "Aksi"];

interface Props {
  rows: Pesanan[];
  onAdvance: (id: string) => void;
  onReject: (id: string) => void;
}

export function OrdersTable({ rows, onAdvance, onReject }: Props) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] text-left text-sm">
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
          {rows.length === 0 && (
            <tr>
              <td colSpan={kolom.length} className="px-5 py-12 text-center text-muted">
                Tidak ada pesanan yang cocok.
              </td>
            </tr>
          )}
          {rows.map((o) => (
            <tr key={o.id} className={cx("border-t border-line", o.status === "Baru" && "bg-gold-50/50")}>
              <td className="px-5 py-4 font-semibold">
                <Link href={`/pesanan/${o.id.slice(1)}`} className="hover:underline">
                  {o.id}
                </Link>
              </td>
              <td className="px-5 py-4">
                <p className="font-medium">{o.pembeli}</p>
                <p className="mt-0.5 text-xs text-muted">Ambil di lapak</p>
              </td>
              <td className="px-5 py-4 text-xs">
                <p>{o.items}</p>
                <p className="mt-0.5 text-muted">{o.itemsDetail}</p>
              </td>
              <td className="px-5 py-4 font-semibold">{rupiah(o.total)}</td>
              <td className="px-5 py-4 text-xs">
                <p>{o.waktu}</p>
                <p className="mt-0.5 text-muted">{o.tanggal}</p>
              </td>
              <td className="px-5 py-4 text-xs">
                <p>
                  <MetodeLabel metode={o.metode} />
                </p>
                <p className={cx("mt-0.5", o.lunas ? "text-forest-700" : "text-gold-600")}>{o.lunas ? "Lunas" : "Belum bayar"}</p>
              </td>
              <td className="px-5 py-4">
                <Badge tone={statusTone[o.status]}>{o.status}</Badge>
              </td>
              <td className="px-5 py-4">
                {o.status === "Selesai" || o.status === "Dibatalkan" ? (
                  <Link href={`/pesanan/${o.id.slice(1)}`} className={`${btn.outline} min-w-[86px] px-4 py-2`}>
                    Detail
                  </Link>
                ) : (
                  <div className="flex gap-2">
                    <button onClick={() => onAdvance(o.id)} className={`${o.status === "Baru" ? btn.primary : btn.soft} min-w-[86px] px-4 py-2`}>
                      {o.status === "Baru" ? "Terima" : "Selesai"}
                    </button>
                    {o.status === "Baru" && (
                      <button onClick={() => onReject(o.id)} className={`${btn.outline} px-4 py-2`}>
                        Tolak
                      </button>
                    )}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
