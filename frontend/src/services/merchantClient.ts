import type { AuthResult, StatusPedagang } from "@/types";
import { ApiError, request } from "./api";

// Dipanggil dari browser (hook). Lewat route handler Next karena token ada di cookie httpOnly.
export const merchantClient = {
  async setStatus(id: number, status: StatusPedagang): Promise<AuthResult> {
    try {
      return await request<AuthResult>(`/api/merchants/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    } catch (e) {
      return { ok: false, message: e instanceof ApiError ? e.message : "Tidak dapat terhubung ke server." };
    }
  },
};
