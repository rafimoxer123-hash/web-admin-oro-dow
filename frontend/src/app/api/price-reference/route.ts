import { forwardToBackend } from "@/services/forward";

// Rentang harga wajar untuk nama + kategori produk (dipakai petunjuk di formulir produk).
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = new URLSearchParams({ nama: searchParams.get("nama") ?? "", kategori: searchParams.get("kategori") ?? "" });
  return forwardToBackend(`/price-reference?${query}`, "GET");
}
