import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { ApiError, BACKEND_URL, request } from "@/services/api";
import type { Produk } from "@/types";

export async function GET(request_: Request) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ ok: false, message: "Belum login." }, { status: 401 });
  }

  const query = new URL(request_.url).searchParams.toString();
  try {
    const res = await request<{ data: Produk[]; meta: unknown }>(`${BACKEND_URL}/products?${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return NextResponse.json(res);
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json({ ok: false, message: e.message }, { status: e.status });
    }
    return NextResponse.json({ ok: false, message: "Backend tidak dapat dihubungi." }, { status: 502 });
  }
}

// Menambah produk baru ke backend dengan token dari cookie httpOnly.
export async function POST(request_: Request) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ ok: false, message: "Belum login." }, { status: 401 });
  }

  const body = await request_.json().catch(() => null);

  try {
    const res = await request<{ data: Produk }>(`${BACKEND_URL}/products`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body ?? {}),
    });
    return NextResponse.json({ ok: true, data: res.data }, { status: 201 });
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json({ ok: false, message: e.message }, { status: e.status });
    }
    return NextResponse.json({ ok: false, message: "Backend tidak dapat dihubungi." }, { status: 502 });
  }
}
