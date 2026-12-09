import { CircleHelp, History, LayoutGrid, LineChart, ShoppingBag, Star, Store, Tags, UserCog, Users, UtensilsCrossed, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Angka di samping menu diisi dari data nyata saat ditampilkan (lihat Sidebar), bukan di sini */
  badge?: number;
}

export const navItems: NavItem[] = [
  { href: "/", label: "Ringkasan", icon: LayoutGrid },
  { href: "/pesanan", label: "Pesanan", icon: ShoppingBag },
  { href: "/menu", label: "Kelola Menu", icon: UtensilsCrossed },
  { href: "/laporan", label: "Laporan Keuangan", icon: LineChart },
  { href: "/ulasan", label: "Ulasan Pembeli", icon: Star },
  { href: "/profil", label: "Profil Toko", icon: Store },
  { href: "/bantuan", label: "Pusat Bantuan & FAQ", icon: CircleHelp },
];

/** Menu untuk pengelola pasar (role admin). */
export const navItemsAdmin: NavItem[] = [
  { href: "/pedagang", label: "Pedagang Terdaftar", icon: Users },
  { href: "/bantuan", label: "Pusat Bantuan & FAQ", icon: CircleHelp },
];

/** Menu untuk super admin: mengelola seluruh pasar. */
export const navItemsSuper: NavItem[] = [
  { href: "/super", label: "Ringkasan Pasar", icon: LayoutGrid },
  { href: "/super/toko", label: "Kelola Toko", icon: Store },
  { href: "/super/ulasan", label: "Ulasan Toko", icon: Star },
  { href: "/super/pengguna", label: "Kelola Akun", icon: UserCog },
  { href: "/super/harga", label: "Harga Acuan", icon: Tags },
  { href: "/super/audit", label: "Log Audit", icon: History },
];

const judulHalaman: Record<string, string> = {
  "/": "Ringkasan",
  "/pedagang": "Pedagang Terdaftar",
  "/super": "Ringkasan Pasar",
  "/super/toko": "Kelola Toko",
  "/super/ulasan": "Ulasan Toko",
  "/ulasan": "Ulasan Pembeli",
  "/super/pengguna": "Kelola Akun",
  "/super/harga": "Harga Acuan",
  "/super/audit": "Log Audit",
  "/pesanan": "Pesanan",
  "/menu": "Kelola Menu",
  "/laporan": "Laporan Keuangan",
  "/profil": "Profil Toko",
  "/notifikasi": "Notifikasi",
  "/bantuan": "Pusat Bantuan & FAQ",
};

export function judulDariPath(pathname: string) {
  if (judulHalaman[pathname]) return judulHalaman[pathname];

  const match = Object.entries(judulHalaman)
    .filter(([href]) => href !== "/" && href !== "/super" && (pathname === href || pathname.startsWith(`${href}/`)))
    .sort((a, b) => b[0].length - a[0].length)[0];

  return match?.[1] ?? "";
}

export function isNavAktif(href: string, pathname: string) {
  if (href === "/" || href === "/super") {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}