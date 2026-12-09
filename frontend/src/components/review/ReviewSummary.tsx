import { Star } from "lucide-react";
import { Card } from "@/components/ui";
import type { RingkasanUlasan } from "@/types";

/** Bintang 1–5 (terisi sesuai nilai, dibulatkan). */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} dari 5 bintang`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} className={i <= Math.round(value) ? "fill-gold-600 text-gold-600" : "text-line"} />
      ))}
    </span>
  );
}

/** Kartu rata-rata rating, jumlah pemberi rating, dan sebaran per bintang. */
export function ReviewSummary({ ringkasan, keterangan }: { ringkasan: RingkasanUlasan; keterangan: string }) {
  const { rating, jumlah, perBintang } = ringkasan;

  return (
    <Card className="mb-6 grid gap-6 p-5 sm:grid-cols-[220px_1fr]">
      <div className="flex flex-col justify-center">
        <p className="text-sm text-muted">Rata-rata rating</p>
        <p className="mt-2 text-4xl font-bold tracking-tight text-forest-950">{rating === null ? "–" : rating.toFixed(1).replace(".", ",")}</p>
        <div className="mt-2">
          <Stars value={rating ?? 0} size={16} />
        </div>
        <p className="mt-2 text-xs text-muted">
          {jumlah} pembeli memberi rating · {keterangan}
        </p>
      </div>

      <div className="flex flex-col justify-center gap-2">
        {(["5", "4", "3", "2", "1"] as const).map((b) => {
          const n = perBintang[b];
          const lebar = jumlah > 0 ? (n / jumlah) * 100 : 0;
          return (
            <div key={b} className="flex items-center gap-3 text-xs">
              <span className="flex w-8 items-center gap-1 font-semibold">
                {b} <Star size={11} className="fill-gold-600 text-gold-600" />
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-line/60">
                <div className="h-full rounded-full bg-gold-600" style={{ width: `${lebar}%` }} />
              </div>
              <span className="w-8 text-right text-muted">{n}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
