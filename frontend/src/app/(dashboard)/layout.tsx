import { cookies } from "next/headers";
import { Suspense } from "react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { SESSION_COOKIE } from "@/lib/auth";
import { bacaSesi } from "@/lib/session";
import { orderService } from "@/services/orderService";
import { storeService } from "@/services/storeService";
import type { Toko } from "@/types";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<p className="py-20 text-center text-sm text-muted">Memuat…</p>}>
      <ShellPengguna>{children}</ShellPengguna>
    </Suspense>
  );
}

async function ShellPengguna({ children }: { children: React.ReactNode }) {
  const sesi = bacaSesi((await cookies()).get(SESSION_COOKIE)?.value);

  // Pengelola dan super admin tidak punya toko; profil di pojok atas memakai nama akunnya
  if (sesi?.role === "admin" || sesi?.role === "superadmin") {
    const superAdmin = sesi.role === "superadmin";
    const profil: Toko = { nama: sesi.nama || (superAdmin ? "Super Admin" : "Pengelola Pasar"), pemilik: sesi.nama, lokasi: superAdmin ? "Pusat pengelolaan" : "Kantor pengelola", inisial: superAdmin ? "SA" : "PP", telepon: "", deskripsi: "", jamBuka: "", jamTutup: "", jam: "", foto: null };
    return (
      <DashboardShell toko={profil} peran={sesi.role}>
        {children}
      </DashboardShell>
    );
  }

  // Angka di menu Pesanan = pesanan Baru yang belum diterima; bila gagal dimuat, angka disembunyikan (bukan menggagalkan halaman)
  const [toko, pesananBaru] = await Promise.all([storeService.getProfile(), orderService.countBaru().catch(() => 0)]);
  return (
    <DashboardShell toko={toko} pesananBaru={pesananBaru}>
      {children}
    </DashboardShell>
  );
}
