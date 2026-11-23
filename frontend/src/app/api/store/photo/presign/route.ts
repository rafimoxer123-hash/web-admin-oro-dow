import { forwardToBackend } from "@/services/forward";

// Meminta presigned URL ke backend (token dari cookie httpOnly). Hanya tipe dan ukuran yang dikirim, bukan berkasnya.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  return forwardToBackend("/store/photo/presign", "POST", { tipe: body?.tipe, ukuran: body?.ukuran });
}
