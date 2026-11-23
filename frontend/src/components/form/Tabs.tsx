"use client";

import { cx } from "@/lib/cn";

interface Props<T extends string> {
  items: { key: T; label: string }[];
  value: T;
  onChange: (k: T) => void;
  className?: string;
}

export function Tabs<T extends string>({ items, value, onChange, className }: Props<T>) {
  return (
    <div role="tablist" className={cx("flex gap-6 overflow-x-auto overflow-y-hidden border-b border-line px-5", className)}>
      {items.map((t) => (
        <button
          key={t.key}
          role="tab"
          aria-selected={t.key === value}
          onClick={() => onChange(t.key)}
          className={cx("-mb-px whitespace-nowrap border-b-2 py-3.5 text-sm transition", t.key === value ? "border-forest-900 font-semibold text-forest-950" : "border-transparent text-muted hover:text-forest-950")}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
