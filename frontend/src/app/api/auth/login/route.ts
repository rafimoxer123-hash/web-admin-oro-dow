import { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/auth";
import { ApiError, BACKEND_URL, request } from "@/services/api";
import type { LoginPayload } from "@/types";

interface LoginResponse {
  data: { token: string };
}

// Meneruskan kredensial ke backend, lalu menyimpan token JWT di cookie httpOnly
// (tidak bisa dibaca JavaScript di browser) yang dicek oleh proxy.ts.
export async function POST(request_: Request) {
  const body = (await request_.json().catch(() => null)) as Partial<LoginPayload> | null;
  if (!body?.email || !body.password) {
    return NextResponse.json({ ok: false, message: "Email dan kata sandi wajib diisi." }, { status: 400 });
  }

  try {
    const res = await request<LoginResponse>(`${BACKEND_URL}/auth/login`, {
      method: "POST",
      body: JSON.stringify({ email: body.email, password: body.password, portal: body.portal === "pengelola" ? "pengelola" : "pedagang" }),
    });

    const out = NextResponse.json({ ok: true });
    out.cookies.set(SESSION_COOKIE, res.data.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      // "Ingat saya" → cookie bertahan 7 hari; jika tidak, hilang saat browser ditutup
      maxAge: body.remember ? SESSION_MAX_AGE : undefined,
    });
    return out;
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json({ ok: false, message: e.message }, { status: e.status });
    }
    return NextResponse.json({ ok: false, message: "Backend tidak dapat dihubungi. Pastikan server backend dan MySQL menyala." }, { status: 502 });
  }
}
