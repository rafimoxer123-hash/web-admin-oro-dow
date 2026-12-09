import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { BACKEND_URL, request } from "@/services/api";
import { balasanGalatBackend } from "@/services/forward";
import type { Produk } from "@/types";

// Meneruskan perubahan produk (mis. aktif/nonaktif) ke backend dengan token dari cookie httpOnly.
export async function PATCH(request_: Request, { params }: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ ok: false, message: "Belum login." }, { status: 401 });
  }

  const { id } = await params;
  const body = await request_.json().catch(() => null);

  try {
    const res = await request<{ data: Produk }>(`${BACKEND_URL}/products/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body ?? {}),
    });
    return NextResponse.json({ ok: true, data: res.data });
  } catch (e) {
    return balasanGalatBackend(e);
  }
}

// Meneruskan penghapusan produk ke backend dengan token dari cookie httpOnly.
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ ok: false, message: "Belum login." }, { status: 401 });
  }

  const { id } = await params;

  try {
    const res = await request<{ message?: string }>(`${BACKEND_URL}/products/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    return NextResponse.json({ ok: true, message: res.message });
  } catch (e) {
    return balasanGalatBackend(e);
  }
}