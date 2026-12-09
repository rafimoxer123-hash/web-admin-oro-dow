import { forwardToBackend } from "@/services/forward";

// Membatalkan kurir yang masih bisa dibatalkan; alasan opsional (maks. 200 karakter, diperiksa backend).
export async function POST(request: Request, { params }: { params: Promise<{ kode: string }> }) {
  const { kode } = await params;
  const body = await request.json().catch(() => null);
  const alasan = typeof body?.alasan === "string" && body.alasan.trim() !== "" ? body.alasan : undefined;
  return forwardToBackend(`/orders/${encodeURIComponent(kode)}/kurir/batal`, "POST", { alasan });
}
