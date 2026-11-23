import type { AuthResult, LoginPayload, RegisterPayload } from "@/types";
import { ApiError, request } from "./api";

async function call(url: string, body?: unknown): Promise<AuthResult> {
  try {
    return await request<AuthResult>(url, { method: "POST", body: body ? JSON.stringify(body) : undefined });
  } catch (e) {
    return { ok: false, message: e instanceof ApiError ? e.message : "Tidak dapat terhubung ke server." };
  }
}

// Memanggil route handler Next (src/app/api/auth/*) yang mengatur cookie sesi.
// Saat backend punya endpoint login, ubah handler tersebut agar meneruskan ke BACKEND_URL.
export const authService = {
  login: (payload: LoginPayload) => call("/api/auth/login", payload),
  register: (payload: RegisterPayload) => call("/api/auth/register", payload),
  logout: () => call("/api/auth/logout"),
};
