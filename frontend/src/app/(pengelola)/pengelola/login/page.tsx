import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { DOMAIN_PENGELOLA } from "@/lib/auth";
import { PengelolaLoginForm } from "./components/PengelolaLoginForm";

export const metadata = { title: "Portal Pengelola · Pasar Oro-Oro Dowo" };

export default function PengelolaLoginPage() {
  return (
    <div className="w-full max-w-[460px] rounded-2xl bg-white p-8 text-forest-950 shadow-xl sm:p-10">
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-gold-600">
        <ShieldCheck size={14} /> Portal pengelola
      </p>
      <h1 className="mt-3 text-[28px] font-bold tracking-tight">Masuk sebagai pengelola</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Khusus pengelola pasar dan super admin. Gunakan email resmi <span className="font-semibold text-forest-950">@{DOMAIN_PENGELOLA}</span>.
      </p>

      <PengelolaLoginForm />

      <p className="mt-7 border-t border-line pt-5 text-center text-xs text-muted">
        Anda pedagang?{" "}
        <Link href="/login" className="font-semibold text-forest-950 hover:underline">
          Masuk lewat halaman pedagang
        </Link>
      </p>
    </div>
  );
}
