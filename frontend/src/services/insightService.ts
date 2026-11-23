import type { Insight } from "@/types";
import { authRequest } from "./serverApi";

// Dipanggil dari Server Component. Untuk membuat/meninjau insight dari browser lihat aiClient.ts.
export const insightService = {
  async getLatest(): Promise<Insight | null> {
    const res = await authRequest<{ data: Insight | null }>("/insights");
    return res.data;
  },
};
