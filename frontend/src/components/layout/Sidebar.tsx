"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Headset, PanelLeftClose, Store } from "lucide-react";
import { cx } from "@/lib/cn";
import { STAFF_LOGIN_PATH } from "@/lib/auth";
import { isNavAktif, navItems, navItemsAdmin, navItemsSuper } from "@/lib/navigation";
import type { Peran } from "@/lib/session";
import { LogoutButton } from "./LogoutButton";

export function Sidebar({ onNavigate, peran = "pedagang", pesananBaru = 0 }: { onNavigate?: () => void; peran?: Peran; pesananBaru?: number }) {
  const pathname = usePathname();
  const items = peran === "superadmin" ? navItemsSuper : peran === "admin" ? navItemsAdmin : navItems;
  return (
    <div className="flex h-full flex-col bg-forest-900 px-5 py-6 text-white">
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-forest-800 text-gold-500">
          <Store size={22} />
        </span>
        <div>
          <p className="text-[15px] font-semibold leading-tight text-white">Pasar Oro-Oro Dowo</p>
          <p className="mt-0.5 text-[10px] uppercase tracking-wider text-white/60">Malang · Sejak 1932</p>
        </div>
      </div>

      <p className="mb-3 mt-10 text-[10px] font-semibold uppercase tracking-wider text-white/60">{peran === "superadmin" ? "Ruang super admin" : peran === "admin" ? "Ruang pengelola" : "Ruang pedagang"}</p>
      <nav className="flex flex-col gap-2" aria-label="Menu utama">
        {items.map(({ href, label, icon: I, badge: badgeStatis }) => {
          // Angka menu Pesanan berasal dari jumlah pesanan Baru yang sebenarnya; disembunyikan bila nol
          const badge = href === "/pesanan" ? (pesananBaru > 0 ? pesananBaru : undefined) : badgeStatis;
          const aktif = isNavAktif(href, pathname);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={aktif ? "page" : undefined}
              className={cx("flex items-center gap-3 rounded-lg border-l-[3px] px-3 py-3.5 text-sm transition", aktif ? "border-gold-500 bg-white/10 font-semibold" : "border-transparent text-white/70 hover:bg-white/5 hover:text-white")}
            >
              <I size={18} className="shrink-0" />
              <span className="flex-1">{label}</span>
              {badge !== undefined && <span className="rounded-md bg-gold-500 px-1.5 py-0.5 text-[11px] font-bold text-forest-950">{badge > 99 ? "99+" : badge}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Kotak bantuan ditujukan untuk pedagang dan pengelola; super admin tidak membutuhkannya */}
      {peran === "superadmin" ? (
        <div className="mt-auto" />
      ) : (
        <div className="mt-auto rounded-xl border border-white/10 bg-white/5 p-4">
          <Headset size={20} className="text-gold-500" />
          <p className="mt-3 text-sm font-semibold">Butuh bantuan?</p>
          <p className="mt-1 text-xs leading-relaxed text-white/60">Tim pasar siap membantu usaha Anda.</p>
          <Link href="/bantuan" onClick={onNavigate} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-gold-500 hover:underline">
            Hubungi pengelola <ArrowUpRight size={12} />
          </Link>
        </div>
      )}

      <LogoutButton keLogin={peran === "pedagang" ? undefined : STAFF_LOGIN_PATH} />
      <div className="mt-5 flex items-center justify-between text-[11px] text-white/50">
        <span>© 2026 Pasar Oro-Oro Dowo</span>
        <PanelLeftClose size={16} aria-hidden />
      </div>
    </div>
  );
}
