import Link from "next/link";
import { ArrowLeft, BadgeCheck } from "lucide-react";
import { RegisterForm } from "./components/RegisterForm";

export const metadata = { title: "Daftar Pedagang · Pasar Oro-Oro Dowo" };

export default function DaftarPage() {
  return (
    <>
      <div className="px-6 pt-8 sm:px-14">
        <Link href="/login" className="inline-flex items-center gap-2 text-sm text-forest-950 hover:underline">
          <ArrowLeft size={16} /> Kembali ke halaman masuk
        </Link>
      </div>

      <div className="flex flex-1 justify-center px-6 py-8">
        <div className="w-full max-w-[620px]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gold-600">Bergabung dengan komunitas</p>
          <h1 className="mt-3 text-[32px] font-bold tracking-tight text-forest-950">Mulai langkah digital Anda</h1>
          <p className="mt-2 text-sm text-muted">Daftarkan lapak Anda dan jangkau lebih banyak pelanggan.</p>

          <RegisterForm />

          <p className="mt-5 text-center text-sm text-muted">
            Sudah punya akun?{" "}
            <Link href="/login" className="font-semibold text-forest-950 hover:underline">
              Masuk di sini
            </Link>
          </p>

          <div className="mt-10 flex items-center gap-3 rounded-lg bg-forest-50 px-4 py-4 text-xs text-forest-950">
            <BadgeCheck size={18} className="shrink-0 text-forest-700" />
            Pendaftaran diverifikasi pengelola pasar dalam 1–2 hari kerja. Tidak ada biaya pendaftaran.
          </div>
        </div>
      </div>

      <p className="px-6 pb-7 text-xs text-muted sm:px-14">© 2026 Pasar Oro-Oro Dowo · Kota Malang</p>
    </>
  );
}
