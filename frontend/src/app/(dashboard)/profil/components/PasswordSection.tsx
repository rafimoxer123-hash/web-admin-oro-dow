import { Lock, ShieldCheck } from "lucide-react";
import { Field } from "@/components/form";
import { Card } from "@/components/ui";
import { SectionHead } from "./SectionHead";

export function PasswordSection() {
  return (
    <Card className="p-6">
      <SectionHead icon={ShieldCheck} title="Ulang Kata Sandi" desc="Biarkan kosong jika Anda tidak ingin mengganti kata sandi." />
      <div className="mt-6 grid gap-5 md:grid-cols-3">
        <Field label="Kata Sandi Saat Ini" name="lama" password autoComplete="current-password" placeholder="Masukkan kata sandi" />
        <Field label="Kata Sandi Baru" name="baru" password autoComplete="new-password" minLength={8} placeholder="Buat kata sandi baru" />
        <Field label="Konfirmasi Kata Sandi" name="konfirmasi" password autoComplete="new-password" placeholder="Ulangi kata sandi baru" />
      </div>
      <p className="mt-4 flex items-center gap-2 text-xs text-muted">
        <Lock size={13} /> Gunakan minimal 8 karakter dengan kombinasi huruf dan angka.
      </p>
    </Card>
  );
}
