import { forwardToBackend } from "@/services/forward";

// Meneruskan semua panggilan super admin dari browser ke backend /api/super/*.
// Token diambil dari cookie httpOnly; hak akses sebenarnya (khusus superadmin) dicek ulang oleh backend.
type Konteks = { params: Promise<{ path: string[] }> };

async function alamat(request: Request, { params }: Konteks) {
  const { path } = await params;
  return `/super/${path.map(encodeURIComponent).join("/")}${new URL(request.url).search}`;
}

export async function GET(request: Request, ctx: Konteks) {
  return forwardToBackend(await alamat(request, ctx), "GET");
}

export async function POST(request: Request, ctx: Konteks) {
  return forwardToBackend(await alamat(request, ctx), "POST", await request.json().catch(() => null), 201);
}

export async function PATCH(request: Request, ctx: Konteks) {
  return forwardToBackend(await alamat(request, ctx), "PATCH", await request.json().catch(() => null));
}

export async function DELETE(request: Request, ctx: Konteks) {
  return forwardToBackend(await alamat(request, ctx), "DELETE");
}
