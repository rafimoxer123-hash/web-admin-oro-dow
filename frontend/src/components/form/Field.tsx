"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import { cx } from "@/lib/cn";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  icon?: LucideIcon;
  password?: boolean;
}

export function Field({ label, hint, error, icon: I, password, id, className, ...rest }: FieldProps) {
  const [show, setShow] = useState(false);
  const fid = id ?? rest.name;
  return (
    <div className={className}>
      <label htmlFor={fid} className="mb-2 block text-sm font-semibold text-forest-950">
        {label}
      </label>
      <div className="relative">
        <input
          id={fid}
          {...rest}
          type={password ? (show ? "text" : "password") : rest.type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fid}-error` : undefined}
          className={cx("h-12 w-full rounded-lg border border-line bg-white px-3.5 text-sm outline-none placeholder:text-muted/70 focus:border-forest-700 focus:ring-2 focus:ring-forest-100", error && "border-danger focus:border-danger focus:ring-danger-50", (I || password) && "pr-11")}
        />
        {password ? (
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-forest-950">
            {show ? <Eye size={18} /> : <EyeOff size={18} />}
          </button>
        ) : (
          I && <I size={18} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
        )}
      </div>
      {error ? (
        <p id={`${fid}-error`} role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      ) : (
        hint && <p className="mt-2 text-xs text-muted">{hint}</p>
      )}
    </div>
  );
}
