import { forwardToBackend } from "@/services/forward";

// Meneruskan perubahan identitas toko (WhatsApp, deskripsi, jam operasional) ke backend dengan token dari cookie httpOnly.
export async function PATCH(request: Request) {
  const b = await request.json().catch(() => null);
  return forwardToBackend("/store/info", "PATCH", { telepon: b?.telepon, deskripsi: b?.deskripsi, jamBuka: b?.jamBuka, jamTutup: b?.jamTutup });
}
