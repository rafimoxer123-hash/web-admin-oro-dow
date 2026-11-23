import type { Pedagang } from "@/types";
import { authRequest } from "./serverApi";

// Dipanggil dari Server Component (khusus pengelola pasar). Untuk verifikasi dari browser lihat merchantClient.ts.
export const merchantService = {
  async getAll(): Promise<Pedagang[]> {
    const res = await authRequest<{ data: Pedagang[] }>("/merchants");
    return res.data;
  },
};
