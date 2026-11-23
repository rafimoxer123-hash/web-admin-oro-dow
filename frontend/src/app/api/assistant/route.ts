import { forwardToBackend } from "@/services/forward";

// Meneruskan pertanyaan ke asisten bantuan di backend.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  return forwardToBackend("/assistant/ask", "POST", { pertanyaan: body?.pertanyaan, riwayat: body?.riwayat });
}
