import type { LucideIcon } from "lucide-react";
import { cx } from "@/lib/cn";
import { Card } from "./Card";

export function IconBox({ icon: I, tone = "green" }: { icon: LucideIcon; tone?: "green" | "gold" }) {
  return (
    <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg", tone === "gold" ? "bg-gold-100 text-gold-600" : "bg-forest-50 text-forest-800")}>
      <I size={18} />
    </span>
  );
}

interface StatCardProps {
  label: string;
  value: string;
  note: string;
  icon: LucideIcon;
  tone?: "green" | "gold";
  noteClassName?: string;
}

export function StatCard({ label, value, note, icon, tone, noteClassName }: StatCardProps) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted">{label}</span>
        <IconBox icon={icon} tone={tone} />
      </div>
      <p className="mt-4 whitespace-nowrap text-2xl font-bold tracking-tight text-forest-950 xl:text-[28px]">{value}</p>
      <p className={cx("mt-4 text-xs font-medium", noteClassName ?? "text-forest-700")}>{note}</p>
    </Card>
  );
}
