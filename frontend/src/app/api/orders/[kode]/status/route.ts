import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { ApiError, BACKEND_URL, request } from "@/services/api";

// Meneruskan perubahan status pesanan ke backend dengan token dari cookie httpOnly.
export async function PATCH(request_: Request, { params }: { params: Promise<{ kode: string }> }) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ ok: false, message: "Belum login." }, { status: 401 });
  }

  const { kode } = await params;
  const body = await request_.json().catch(() => null);

  try {
    await request(`${BACKEND_URL}/orders/${encodeURIComponent(kode)}/status`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: body?.status }),
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json({ ok: false, message: e.message }, { status: e.status });
    }
    return NextResponse.json({ ok: false, message: "Backend tidak dapat dihubungi." }, { status: 502 });
  }
}
