"use client";

import { Mail } from "lucide-react";
import { Field } from "@/components/form";
import { btn } from "@/components/ui";
import { useLoginForm } from "@/hooks/useAuthForm";
import { DOMAIN_PENGELOLA } from "@/lib/auth";

export function PengelolaLoginForm() {
  const { onSubmit, error, fieldErrors, pending } = useLoginForm("pengelola");

  return (
    <form className="mt-8 space-y-5" onSubmit={onSubmit} noValidate>
      {error && (
        <p role="alert" className="rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}
      <Field label="Email pengelola" name="email" type="email" autoComplete="username" placeholder={`nama@${DOMAIN_PENGELOLA}`} error={fieldErrors.email} icon={Mail} />
      <Field label="Kata sandi" name="password" password autoComplete="current-password" error={fieldErrors.password} />

      <label className="flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" name="remember" className="size-4 accent-forest-900" /> Ingat saya di perangkat ini
      </label>

      <button type="submit" disabled={pending} className={`${btn.primary} h-12 w-full`}>
        {pending ? "Memproses…" : "Masuk ke portal pengelola"}
      </button>
    </form>
  );
}
