export type Peran = "superadmin" | "admin" | "pedagang";

export interface Sesi {
  role: Peran;
  nama: string;
}

/**
 * Membaca peran dan nama dari payload JWT (tanpa memverifikasi tanda tangan).
 * Hanya untuk mengatur tampilan dan pengalihan di proxy; hak akses sebenarnya selalu dicek ulang di backend.
 */
export function bacaSesi(token: string | undefined): Sesi | null {
  if (!token) return null;
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))));
    return { role: data.role === "superadmin" ? "superadmin" : data.role === "admin" ? "admin" : "pedagang", nama: String(data.nama ?? "") };
  } catch {
    return null;
  }
}
