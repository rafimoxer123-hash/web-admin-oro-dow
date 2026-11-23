import { NextResponse } from "next/server";
import { ApiError, BACKEND_URL, request } from "@/services/api";
import type { RegisterPayload } from "@/types";

export async function POST(request_: Request) {
  const body = (await request_.json().catch(() => null)) as Partial<RegisterPayload> | null;
  if (!body) {
    return NextResponse.json({ ok: false, message: "Data tidak valid." }, { status: 400 });
  }

  try {
    await request(`${BACKEND_URL}/auth/register`, { method: "POST", body: JSON.stringify(body) });
    return NextResponse.json({ ok: true, message: "Pendaftaran diterima. Menunggu verifikasi pengelola pasar." });
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json({ ok: false, message: e.message }, { status: e.status });
    }
    return NextResponse.json({ ok: false, message: "Backend tidak dapat dihubungi. Pastikan server backend dan MySQL menyala." }, { status: 502 });
  }
}
