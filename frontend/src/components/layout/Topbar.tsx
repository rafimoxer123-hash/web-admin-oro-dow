"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Bell, ChevronDown, ChevronRight, Menu } from "lucide-react";
import { judulDariPath } from "@/lib/navigation";
import type { Peran } from "@/lib/session";
import type { Toko } from "@/types";

// Pada route dinamis (mis. /pesanan/[id]) pathname baru diketahui saat runtime,
// jadi bagian ini dibungkus Suspense agar sisa halaman tetap bisa di-prerender.
function PageTitle() {
  const pathname = usePathname();
  return <span className="font-semibold text-forest-950">{judulDariPath(pathname)}</span>;
}

export function Topbar({ toko, peran = "pedagang", onOpenMenu }: { toko: Toko; peran?: Peran; onOpenMenu: () => void }) {
  return (
    <header className="sticky top-0 z-30 flex h-[70px] items-center justify-between border-b border-line bg-white px-4 sm:px-8">
      <div className="flex items-center gap-3 text-sm">
        <button className="lg:hidden" onClick={onOpenMenu} aria-label="Buka menu">
          <Menu size={22} />
        </button>
        <span className="hidden text-muted sm:inline">{peran === "superadmin" ? "Ruang super admin" : peran === "admin" ? "Ruang pengelola" : "Ruang pedagang"}</span>
        <ChevronRight size={14} className="hidden text-muted sm:block" />
        <Suspense fallback={<span className="font-semibold">&nbsp;</span>}>
          <PageTitle />
        </Suspense>
      </div>
      <div className="flex items-center gap-4">
        {/* Notifikasi pesanan hanya untuk pedagang */}
        {peran === "pedagang" && (
          <>
            <Link href="/notifikasi" className="relative text-forest-950" aria-label="Notifikasi">
              <Bell size={20} />
              <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-gold-500" />
            </Link>
            <span className="h-8 w-px bg-line" />
          </>
        )}
        <Link href={peran === "superadmin" ? "/super" : peran === "admin" ? "/pedagang" : "/profil"} aria-label="Buka profil toko" className="flex items-center gap-3 rounded-lg p-1 transition hover:bg-page">
          <span className="grid size-10 place-items-center rounded-lg bg-gold-50 text-sm font-bold text-forest-900">{toko.inisial}</span>
          <div className="hidden text-left leading-tight sm:block">
            <p className="text-sm font-semibold">{toko.nama}</p>
            <p className="text-xs text-muted">{toko.lokasi} · {peran === "superadmin" ? "Super Admin" : peran === "admin" ? "Pengelola" : "Pedagang"}</p>
          </div>
          <ChevronDown size={16} className="text-muted" />
        </Link>
      </div>
    </header>
  );
}
