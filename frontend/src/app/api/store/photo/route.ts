import { forwardToBackend } from "@/services/forward";

// Konfirmasi foto toko ke backend: key cloud (sudah diunggah langsung ke storage) atau base64 (penyimpanan lokal).
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  return forwardToBackend("/store/photo", "POST", { key: body?.key, data: body?.data });
}
