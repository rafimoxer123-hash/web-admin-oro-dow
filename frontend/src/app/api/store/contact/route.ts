import { forwardToBackend } from "@/services/forward";

// Meneruskan perubahan nomor WhatsApp toko ke backend dengan token dari cookie httpOnly.
export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  return forwardToBackend("/store/contact", "PATCH", { telepon: body?.telepon });
}
