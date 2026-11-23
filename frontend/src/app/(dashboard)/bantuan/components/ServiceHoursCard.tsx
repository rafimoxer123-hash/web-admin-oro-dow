import { Building2, Clock } from "lucide-react";
import { Card } from "@/components/ui";

export function ServiceHoursCard() {
  return (
    <Card className="mb-8 flex flex-wrap items-center justify-between gap-6 p-6">
      <div className="flex items-center gap-5">
        <span className="grid size-12 place-items-center rounded-xl bg-gold-50 text-forest-900">
          <Clock size={22} />
        </span>
        <div>
          <p className="text-xs text-muted">Jam layanan pengelola</p>
          <p className="mt-1 text-xl font-semibold text-forest-950">Senin - Minggu, 07.00 - 16.00 WIB</p>
        </div>
      </div>
      <div className="max-w-md text-xs text-muted">
        <p className="flex items-center gap-2 font-semibold text-ink">
          <Building2 size={14} /> Layanan kantor pengelola
        </p>
        <p className="mt-1 leading-relaxed">Untuk konsultasi langsung, datang pada jam layanan. Di luar jam tersebut, sampaikan pertanyaan melalui email.</p>
      </div>
    </Card>
  );
}
