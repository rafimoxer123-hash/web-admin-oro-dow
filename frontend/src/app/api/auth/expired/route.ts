import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { LOGIN_PATH, SESSION_COOKIE, STAFF_LOGIN_PATH } from "@/lib/auth";
import { bacaSesi } from "@/lib/session";

// Dituju saat token ditolak backend: hapus cookie lalu arahkan ke login.
// (Server Component tidak boleh menghapus cookie, dan tanpa ini proxy akan terus mengira pengguna masih login.)
export async function GET(request: Request) {
  // Staf kembali ke Portal Pengelola, pedagang ke login pedagang
  const sesi = bacaSesi((await cookies()).get(SESSION_COOKIE)?.value);
  const res = NextResponse.redirect(new URL(sesi && sesi.role !== "pedagang" ? STAFF_LOGIN_PATH : LOGIN_PATH, request.url));
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
