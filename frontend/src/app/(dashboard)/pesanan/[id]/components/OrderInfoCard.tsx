import { MapPin } from "lucide-react";
import { Card } from "@/components/ui";
import type { Pesanan } from "@/types";

/** Tautan Google Maps: titik koordinat bila pembeli membagikan lokasinya, selain itu pencarian teks alamat. */
export function tautanPeta(alamat: string, lat?: number | null, lng?: number | null) {
  const query = lat != null && lng != null ? `${lat},${lng}` : alamat;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function OrderInfoCard({ order }: { order: Pesanan }) {
  const rows: [string, string][] = [
    ["Nama pembeli", order.pembeli],
    ["Metode pengambilan", order.alamat ? "Diantar ke alamat pembeli" : "Ambil di lapak"],
    ["Waktu masuk", `${order.waktu} · ${order.tanggal}`],
    ["Status pesanan", order.status],
  ];
  if (order.catatan) rows.push(["Catatan pembeli", order.catatan]);

  return (
    <Card className="p-6">
      <h2 className="text-lg font-semibold text-forest-950">Informasi pesanan</h2>
      <dl className="mt-5 grid gap-5 text-sm sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="mt-1 font-semibold">{v}</dd>
          </div>
        ))}
        {order.alamat && (
          <div className="sm:col-span-2">
            <dt className="text-xs text-muted">Alamat pengantaran</dt>
            <dd className="mt-1 font-semibold">{order.alamat}</dd>
            <a
              href={tautanPeta(order.alamat, order.alamatLat, order.alamatLng)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-forest-800 hover:underline"
            >
              <MapPin size={14} /> Buka di Google Maps{order.alamatLat != null ? " (titik tepat)" : ""}
            </a>
          </div>
        )}
      </dl>
    </Card>
  );
}
