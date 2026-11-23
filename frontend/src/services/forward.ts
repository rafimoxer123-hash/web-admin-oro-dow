import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { ApiError, BACKEND_URL, request } from "./api";

/**
 * Untuk route handler: meneruskan permintaan ke backend dengan token dari cookie httpOnly,
 * lalu membungkus hasilnya sebagai { ok, data } atau { ok: false, message }.
 */
export async function forwardToBackend(path: string, method: "GET" | "POST" | "PATCH" | "DELETE", body?: unknown, okStatus = 200) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return NextResponse.json({ ok: false, message: "Belum login." }, { status: 401 });

  try {
    const res = await request<{ data?: unknown }>(`${BACKEND_URL}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}` },
      body: method === "GET" || method === "DELETE" ? undefined : JSON.stringify(body ?? {}),
    });
    return NextResponse.json({ ok: true, data: res.data }, { status: okStatus });
  } catch (e) {
    if (e instanceof ApiError) {
      const res = NextResponse.json({ ok: false, message: e.message }, { status: e.status });
      if (e.status === 401) res.cookies.delete(SESSION_COOKIE);
      return res;
    }
    console.error("forwardToBackend gagal:", e);
    return NextResponse.json({ ok: false, message: "Backend tidak dapat dihubungi." }, { status: 502 });
  }
}
