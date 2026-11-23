import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { ApiError, BACKEND_URL, request } from "@/services/api";

export async function POST() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return NextResponse.json({ ok: true });

  try {
    await request(`${BACKEND_URL}/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(SESSION_COOKIE);
    return res;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      const res = NextResponse.json({ ok: true });
      res.cookies.delete(SESSION_COOKIE);
      return res;
    }

    console.error(JSON.stringify({
      level: "error",
      message: "Backend gagal mencabut sesi saat logout",
      status: error instanceof ApiError ? error.status : undefined,
    }));
    const res = NextResponse.json({
      ok: false,
      message: "Cookie lokal dihapus, tetapi server belum dapat mencabut token. Token yang tersalin masih berlaku sampai kedaluwarsa.",
    }, { status: 502 });
    res.cookies.delete(SESSION_COOKIE);
    return res;
  }
}
