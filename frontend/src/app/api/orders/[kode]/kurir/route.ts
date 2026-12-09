import { forwardToBackend } from "@/services/forward";

// Kurir on-demand (GoSend / GrabExpress) untuk satu pesanan, diteruskan ke backend dengan token dari cookie httpOnly.
// Status dan pesan galat backend (400/404/409/502/503) diteruskan apa adanya.
type Konteks = { params: Promise<{ kode: string }> };

async function alamat({ params }: Konteks) {
  const { kode } = await params;
  return `/orders/${encodeURIComponent(kode)}/kurir`;
}

/** Info kurir: mode, boleh memanggil atau tidak (beserta alasannya), dan pengiriman terakhir. */
export async function GET(_request: Request, ctx: Konteks) {
  return forwardToBackend(await alamat(ctx), "GET");
}

/** Memesan kurir: { kurir: "gojek" | "grab", layanan: "instant" | "same_day" | "instant_car" }. */
export async function POST(request: Request, ctx: Konteks) {
  const body = await request.json().catch(() => null);
  return forwardToBackend(await alamat(ctx), "POST", { kurir: body?.kurir, layanan: body?.layanan }, 201);
}
