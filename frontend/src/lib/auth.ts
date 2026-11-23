// Konstanta autentikasi yang dipakai bersama oleh proxy.ts, route handler, dan service.

export const SESSION_COOKIE = "session";

/** Halaman untuk tamu: pengguna yang sudah masuk akan diarahkan ke dasbor. */
export const AUTH_ROUTES = ["/login", "/daftar", "/register", "/pengelola/login"];

/** Halaman yang boleh dibuka tanpa login (selain AUTH_ROUTES). */
export const PUBLIC_ROUTES = ["/bantuan"];

/** Route handler yang menghapus cookie sesi lalu mengarahkan ke login (dipakai saat token ditolak backend). */
export const SESSION_EXPIRED_PATH = "/api/auth/expired";

export const LOGIN_PATH = "/login";

/** Halaman masuk khusus pengelola pasar dan super admin (terpisah dari login pedagang). */
export const STAFF_LOGIN_PATH = "/pengelola/login";

/** Domain email resmi akun pengelola/super admin; sama dengan STAFF_EMAIL_DOMAIN di backend. */
export const DOMAIN_PENGELOLA = "pasaroroorodowo.id";
export const HOME_PATH = "/";

export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 hari (saat "Ingat saya")

/** Beranda pengelola pasar (role admin). Halaman pedagang lain tidak untuk admin, dan sebaliknya. */
export const ADMIN_HOME_PATH = "/pedagang";

/** Beranda super admin; seluruh halamannya berada di bawah /super. */
export const SUPER_HOME_PATH = "/super";
