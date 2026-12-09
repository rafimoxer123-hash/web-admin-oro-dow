import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { ApiError, BACKEND_URL, request } from "./api";

/**
 * Untuk route handler: balasan saat permintaan ke backend gagal, { ok: false, message } dengan status dari backend
 * (502 bila backend tidak dapat dihubungi). Token ditolak backend (401: kedaluwarsa, atau sesi dicabut karena keluar
 * di perangkat lain) juga menghapus cookie sesi, agar permintaan berikutnya (termasuk pemantauan berkala) berhenti di
 * route handler dan tidak terus mengirim token mati ke backend, yang menghitungnya per IP server Next (jatah yang sama
 * dengan login). Halaman berikutnya diarahkan proxy ke login.
 */
export function balasanGalatBackend(e: unknown) {
  if (e instanceof ApiError) {
    const res = NextResponse.json({ ok: false, message: e.message }, { status: e.status });
    if (e.status === 401) res.cookies.delete(SESSION_COOKIE);
    return res;
  }
  return NextResponse.json({ ok: false, message: "Backend tidak dapat dihubungi." }, { status: 502 });
}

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
    if (!(e instanceof ApiError)) console.error("forwardToBackend gagal:", e);
    return balasanGalatBackend(e);
  }
}
