import { forwardToBackend } from "@/services/forward";

// Pilihan tarif GoSend / GrabExpress untuk pesanan ini (backend menolak dengan 400 bila kurir belum bisa dipanggil).
export async function GET(_request: Request, { params }: { params: Promise<{ kode: string }> }) {
  const { kode } = await params;
  return forwardToBackend(`/orders/${encodeURIComponent(kode)}/kurir/tarif`, "GET");
}
