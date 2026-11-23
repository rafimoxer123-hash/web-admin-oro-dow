"use client";

import { ChevronDown } from "lucide-react";

interface Props<T extends string> {
  value: T;
  onChange: (v: T) => void;
  options: readonly T[];
  label: string;
}

export function FilterSelect<T extends string>({ value, onChange, options, label }: Props<T>) {
  return (
    <label className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        aria-label={label}
        className="h-10 appearance-none rounded-lg border border-line bg-white pl-4 pr-8 text-xs font-semibold outline-none focus:border-forest-700"
      >
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
      <ChevronDown size={12} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
    </label>
  );
}
