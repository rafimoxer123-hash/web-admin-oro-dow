import Link from "next/link";
import { CircleHelp, ShieldCheck } from "lucide-react";
import { LoginForm } from "./components/LoginForm";

export const metadata = { title: "Masuk · Pasar Oro-Oro Dowo" };

export default function LoginPage() {
  return (
    <>
      <div className="flex justify-end px-6 pt-8 sm:px-14">
        <Link href="/bantuan" className="flex items-center gap-2 text-sm text-muted hover:text-forest-950">
          <CircleHelp size={16} /> Pusat bantuan
        </Link>
      </div>

      <div className="flex flex-1 items-center justify-center px-6 py-10">
        <div className="w-full max-w-[520px]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gold-600">Portal pedagang</p>
          <h1 className="mt-3 text-[32px] font-bold tracking-tight text-forest-950">Selamat datang kembali</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">Masuk untuk mengelola warung, pesanan, dan pendapatan Anda dalam satu tempat.</p>

          <LoginForm />

          <p className="mt-7 text-center text-sm text-muted">
            Belum punya akun?{" "}
            <Link href="/daftar" className="font-semibold text-forest-950 hover:underline">
              Daftar sebagai pedagang
            </Link>
          </p>
          <p className="mt-4 text-center text-xs text-muted">
            Pengelola pasar?{" "}
            <Link href="/pengelola/login" className="font-semibold text-forest-950 hover:underline">
              Masuk lewat Portal Pengelola
            </Link>
          </p>
          <div className="mt-7 flex items-center justify-center gap-2 border-t border-line pt-6 text-xs text-muted">
            <ShieldCheck size={14} /> Data usaha Anda aman dan terlindungi.
          </div>
        </div>
      </div>

      <div className="flex flex-wrap justify-between gap-2 px-6 pb-7 text-xs text-muted sm:px-14">
        <span>© 2026 Pasar Oro-Oro Dowo</span>
        <span>Kebijakan Privasi · Syarat & Ketentuan</span>
      </div>
    </>
  );
}
