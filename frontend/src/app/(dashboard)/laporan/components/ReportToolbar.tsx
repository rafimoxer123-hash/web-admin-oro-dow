import { ArrowDownToLine, ChevronDown } from "lucide-react";
import { Badge, btn } from "@/components/ui";

export function ReportToolbar({ periode }: { periode: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <button className={btn.outline}>
        {periode} <ChevronDown size={12} />
      </button>
      <Badge tone="green">Periode selesai</Badge>
      <div className="ml-auto flex gap-3">
        <button className={btn.outline}>
          <ArrowDownToLine size={14} /> Unduh PDF
        </button>
        <button className={btn.primary}>
          <ArrowDownToLine size={14} /> Ekspor Excel
        </button>
      </div>
    </div>
  );
}
