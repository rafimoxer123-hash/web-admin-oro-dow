import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { BACKEND_URL, request } from "@/services/api";
import { balasanGalatBackend } from "@/services/forward";
import type { PesananDto } from "@/types";

export async function GET(request_: Request) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ ok: false, message: "Belum login." }, { status: 401 });
  }

  const query = new URL(request_.url).searchParams.toString();
  try {
    const res = await request<{ data: PesananDto[]; meta: unknown; counts: unknown; tanggalTersedia: string[] }>(`${BACKEND_URL}/orders?${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return NextResponse.json(res);
  } catch (e) {
    // 401 juga menghapus cookie sesi: pemantauan berkala daftar pesanan tidak terus mengirim token mati ke backend
    return balasanGalatBackend(e);
  }
}
