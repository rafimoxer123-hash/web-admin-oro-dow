import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_HOME_PATH, AUTH_ROUTES, HOME_PATH, LOGIN_PATH, PUBLIC_ROUTES, SESSION_COOKIE, STAFF_LOGIN_PATH, SUPER_HOME_PATH } from "@/lib/auth";
import { bacaSesi } from "@/lib/session";

const METODE_PERUBAHAN = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function originSama(origin: string, originTujuan: string): boolean {
  try {
    return new URL(origin).origin === originTujuan;
  } catch {
    return false;
  }
}

// Di Next.js 16 file "middleware" berganti nama menjadi "proxy" (fungsi dan perilakunya sama).
// Berjalan sebelum halaman dirender: melindungi halaman dasbor dan mengarahkan pengguna sesuai status login dan perannya.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    const origin = request.headers.get("origin");
    const method = request.method === "OPTIONS"
      ? request.headers.get("access-control-request-method")?.toUpperCase() ?? "OPTIONS"
      : request.method;

    if ((origin && !originSama(origin, request.nextUrl.origin)) || (METODE_PERUBAHAN.has(method) && !origin)) {
      return NextResponse.json(
        { ok: false, code: "CSRF_ORIGIN", message: "Origin permintaan tidak diizinkan." },
        { status: 403 },
      );
    }
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const sesi = bacaSesi(token);
  const loggedIn = Boolean(token);

  const isAuthRoute = AUTH_ROUTES.includes(pathname);
  const isPublic = isAuthRoute || PUBLIC_ROUTES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const dibawah = (awal: string) => pathname === awal || pathname.startsWith(`${awal}/`);
  const isAdminPage = dibawah(ADMIN_HOME_PATH);
  const isSuperPage = dibawah(SUPER_HOME_PATH);
  const beranda = sesi?.role === "superadmin" ? SUPER_HOME_PATH : sesi?.role === "admin" ? ADMIN_HOME_PATH : HOME_PATH;

  // Belum login → paksa ke halaman masuk (simpan tujuan awal di ?from=)
  if (!loggedIn && !isPublic) {
    // Halaman pengelola/super admin punya pintu masuk sendiri
    const url = new URL(isAdminPage || isSuperPage ? STAFF_LOGIN_PATH : LOGIN_PATH, request.url);
    if (pathname !== HOME_PATH) url.searchParams.set("from", pathname);
    return NextResponse.redirect(url);
  }

  // Sudah login → tidak perlu lagi melihat halaman masuk/daftar
  if (loggedIn && isAuthRoute) {
    return NextResponse.redirect(new URL(beranda, request.url));
  }

  // Pembagian ruang berdasarkan peran: setiap peran hanya ke halamannya sendiri
  //   super admin → /super/*, pengelola (admin) → /pedagang/*, pedagang → halaman toko
  if (sesi && !isPublic) {
    const ruangPeran = sesi.role === "superadmin" ? isSuperPage : sesi.role === "admin" ? isAdminPage : !isAdminPage && !isSuperPage;
    if (!ruangPeran) return NextResponse.redirect(new URL(beranda, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/api/:path*",
    "/((?!api|_next/static|_next/image|images|favicon.ico).*)",
  ],
};
