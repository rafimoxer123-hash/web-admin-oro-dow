import type { ReactNode } from "react";
import { cx } from "@/lib/cn";

const tones = {
  gold: "bg-gold-100 text-gold-600",
  green: "bg-forest-50 text-forest-700",
  blue: "bg-info-50 text-info",
  red: "bg-danger-50 text-danger",
  gray: "bg-line/60 text-muted",
} as const;

export type Tone = keyof typeof tones;

export function Badge({ tone = "gray", dot = true, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium", tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
