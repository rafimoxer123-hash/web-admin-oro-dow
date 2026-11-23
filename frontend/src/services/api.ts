/** Alamat backend Express (lihat folder /backend). Atur lewat NEXT_PUBLIC_API_URL. */
export const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:5000/api";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Pembungkus fetch: JSON in/out dan melempar ApiError jika respons bukan 2xx. */
export async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.message ?? res.statusText, res.status);
  return body as T;
}
