import { CalendarDays } from "lucide-react";
import { TanggalHariIni } from "./TanggalHariIni";

export function PageHeader({ title, subtitle, showDate = true }: { title: string; subtitle: string; showDate?: boolean }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-forest-950 sm:text-[28px]">{title}</h1>
        <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
      </div>
      {showDate && (
        <div className="flex items-center gap-2 pt-2 text-sm text-muted">
          <CalendarDays size={16} />
          <TanggalHariIni />
        </div>
      )}
    </div>
  );
}
