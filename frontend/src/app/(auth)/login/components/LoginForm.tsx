"use client";

import Link from "next/link";
import { Mail } from "lucide-react";
import { Field } from "@/components/form";
import { btn } from "@/components/ui";
import { useLoginForm } from "@/hooks/useAuthForm";
import { FormError } from "../../components/FormError";

export function LoginForm() {
  const { onSubmit, error, fieldErrors, pending } = useLoginForm();

  return (
    <form className="mt-9 space-y-6" onSubmit={onSubmit} noValidate>
      <FormError message={error} />
      <Field label="Email" name="email" error={fieldErrors.email} type="email" autoComplete="email" required defaultValue="legenda@pasaroroorodowo.id" icon={Mail} />
      <Field label="Kata sandi" name="password" error={fieldErrors.password} password autoComplete="current-password" required defaultValue="password1234" />

      <div className="flex items-center justify-between text-sm">
        <label className="flex items-center gap-2 text-muted">
          <input type="checkbox" name="remember" defaultChecked className="size-4 accent-forest-900" /> Ingat saya
        </label>
        <Link href="#" className="font-semibold text-forest-950 hover:underline">
          Lupa kata sandi?
        </Link>
      </div>

      <button type="submit" disabled={pending} className={`${btn.primary} h-12 w-full`}>
        {pending ? "Memproses…" : "Masuk"}
      </button>
    </form>
  );
}
