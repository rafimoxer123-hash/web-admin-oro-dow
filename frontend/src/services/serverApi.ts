import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_EXPIRED_PATH } from "@/lib/auth";
import { ApiError, BACKEND_URL, request } from "./api";

// Hanya untuk Server Component / route handler: membaca token dari cookie httpOnly lalu memanggil backend.
export async function authRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect(SESSION_EXPIRED_PATH);

  try {
    return await request<T>(`${BACKEND_URL}${path}`, {
      ...init,
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, ...init.headers },
    });
  } catch (e) {
    // Token ditolak backend (kedaluwarsa/tidak valid): hapus cookie dan minta login ulang
    if (e instanceof ApiError && e.status === 401) redirect(SESSION_EXPIRED_PATH);
    throw e;
  }
}
