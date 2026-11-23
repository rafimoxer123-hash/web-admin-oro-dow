import type { ReactNode } from "react";
import { cx } from "@/lib/cn";

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cx("rounded-xl border border-line bg-white", className)}>{children}</section>;
}
