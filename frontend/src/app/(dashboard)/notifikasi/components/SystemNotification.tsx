import { ArrowRight, Megaphone } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import type { NotifSistem } from "@/types";

export function SystemNotification({ notif: n }: { notif: NotifSistem }) {
  return (
    <Card className="p-6">
      <div className="flex gap-5">
        <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-gold-50 text-forest-900">
          <Megaphone size={24} />
        </span>
        <div className="flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 text-sm font-semibold">
              Informasi Pengelola Pasar{" "}
              <Badge tone="gray" dot={false}>
                Sistem
              </Badge>
            </div>
            <span className="flex items-center gap-2 text-xs text-muted">
              {n.waktu} {!n.dibaca && <span className="size-2 rounded-full bg-forest-900" />}
            </span>
          </div>
          <h2 className="mt-3 text-xl font-semibold text-forest-950">{n.judul}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{n.isi}</p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted">{n.sumber}</span>
            <button className="flex items-center gap-2 text-sm font-semibold">
              Baca selengkapnya <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </Card>
  );
}
