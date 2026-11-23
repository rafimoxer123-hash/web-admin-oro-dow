import { forwardToBackend } from "@/services/forward";

// Verifikasi manual insight: disetujui atau ditolak.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  return forwardToBackend(`/insights/${encodeURIComponent(id)}/status`, "PATCH", { status: body?.status });
}
