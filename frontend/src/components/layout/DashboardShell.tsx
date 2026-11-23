"use client";

import { Suspense, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import type { Peran } from "@/lib/session";
import type { Toko } from "@/types";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

// Sidebar membaca pathname (menandai menu aktif), jadi dibungkus Suspense bersama placeholder sewarna.
const sidebarFallback = <div className="h-full bg-forest-900" />;

export function DashboardShell({ toko, peran = "pedagang", pesananBaru = 0, children }: { toko: Toko; peran?: Peran; pesananBaru?: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen lg:pl-62">
      <aside className="fixed inset-y-0 left-0 hidden w-62 lg:block">
        <Suspense fallback={sidebarFallback}>
          <Sidebar peran={peran} pesananBaru={pesananBaru} />
        </Suspense>
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} aria-label="Tutup menu" />
          <aside className="relative h-full w-72 max-w-[85%]">
            <Suspense fallback={sidebarFallback}>
              <Sidebar peran={peran} pesananBaru={pesananBaru} onNavigate={() => setOpen(false)} />
            </Suspense>
            <button onClick={() => setOpen(false)} className="absolute right-3 top-4 text-white/70" aria-label="Tutup menu">
              <X size={20} />
            </button>
          </aside>
        </div>
      )}

      <div className="flex min-h-screen flex-col">
        <Topbar toko={toko} peran={peran} onOpenMenu={() => setOpen(true)} />
        <main className="flex-1 px-4 py-8 sm:px-8">{children}</main>
        <footer className="flex flex-wrap justify-between gap-2 px-4 pb-6 text-xs text-muted sm:px-8">
          <span>Pasar Oro-Oro Dowo · Tumbuh bersama, dari Malang.</span>
          <span>Terakhir diperbarui 10.42 WIB</span>
        </footer>
      </div>
    </div>
  );
}
