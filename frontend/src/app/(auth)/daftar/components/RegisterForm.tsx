"use client";

import { Mail, Phone, Store } from "lucide-react";
import { Field } from "@/components/form";
import { btn } from "@/components/ui";
import { useRegisterForm } from "@/hooks/useAuthForm";
import { FormError } from "../../components/FormError";

export function RegisterForm() {
  const { onSubmit, error, fieldErrors, pending } = useRegisterForm();

  return (
    <form className="mt-6 space-y-5" onSubmit={onSubmit} noValidate>
      <FormError message={error} />
      <Field label="Nama toko / usaha" name="toko" error={fieldErrors.toko} placeholder="Warung Legenda" required icon={Store} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Nama pemilik" name="pemilik" error={fieldErrors.pemilik} placeholder="Siti Aminah" required />
        <Field label="Nomor lapak pasar" name="lapak" error={fieldErrors.lapak} placeholder="Blok A-12" required />
      </div>
      <Field label="Email" name="email" error={fieldErrors.email} type="email" autoComplete="email" placeholder="legenda@pasaroroorodowo.id" required icon={Mail} />
      <Field label="Nomor telepon" name="telepon" error={fieldErrors.telepon} type="tel" autoComplete="tel" placeholder="+62 812 3456 7890" required icon={Phone} />
      <Field label="Kata sandi" name="password" error={fieldErrors.password} password autoComplete="new-password" placeholder="Buat kata sandi" required hint="Minimal 8 karakter, gunakan huruf, angka, dan karakter khusus (! @ # dst)." />

      <label className="flex items-start gap-3 text-sm text-muted">
        <input type="checkbox" required className="mt-0.5 size-4 accent-forest-900" />
        Saya menyetujui Syarat & Ketentuan serta Kebijakan Privasi Pasar Oro-Oro Dowo.
      </label>

      <button type="submit" disabled={pending} className={`${btn.primary} h-12 w-full`}>
        {pending ? "Memproses…" : "Daftar sebagai pedagang"}
      </button>
    </form>
  );
}
