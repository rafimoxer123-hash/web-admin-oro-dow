import { keBase64, urlFoto } from "@/lib/media";
import type { AuthResult, KategoriProduk, Produk } from "@/types";
import { ApiError, request } from "./api";
import { unggahKeCloud } from "./unggahCloud";

export interface HalamanProduk {
  data: Produk[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

/** Foto produk -> { fotoKey } (sudah di cloud) atau { foto: base64 } (penyimpanan lokal); kosong bila tanpa foto. */
async function isianFoto(foto: File | null | undefined): Promise<{ fotoKey?: string; foto?: string }> {
  if (!foto) return {};
  const u = await unggahKeCloud(foto);
  return u.mode === "cloud" ? { fotoKey: u.key } : { foto: await keBase64(foto) };
}

export interface ProdukBaru {
  nama: string;
  kategori: KategoriProduk;
  harga: number;
  stok: number;
  /** Foto opsional (JPG/PNG, maks. 2 MB) */
  foto?: File | null;
}

// Dipanggil dari browser (hook). Lewat route handler Next karena token ada di cookie httpOnly.
export const productClient = {
  async getPage(options: { page: number; limit: number; query: string; kategori: string; ketersediaan: string }): Promise<{ ok: true; halaman: HalamanProduk } | { ok: false; message: string }> {
    try {
      const params = new URLSearchParams({ page: String(options.page), limit: String(options.limit) });
      if (options.query) params.set("q", options.query);
      if (options.kategori !== "Semua") params.set("kategori", options.kategori);
      if (options.ketersediaan !== "Semua ketersediaan") params.set("ketersediaan", options.ketersediaan);
      const res = await request<HalamanProduk>(`/api/products?${params}`);
      return { ok: true, halaman: { ...res, data: res.data.map((p) => ({ ...p, foto: urlFoto(p.foto) })) } };
    } catch (e) {
      return { ok: false, message: e instanceof ApiError ? e.message : "Tidak dapat terhubung ke server." };
    }
  },

  async setAktif(id: number, aktif: boolean): Promise<AuthResult> {
    try {
      return await request<AuthResult>(`/api/products/${id}`, { method: "PATCH", body: JSON.stringify({ aktif }) });
    } catch (e) {
      return { ok: false, message: e instanceof ApiError ? e.message : "Tidak dapat terhubung ke server." };
    }
  },

  /** Mengubah produk yang sudah ada (nama, kategori, harga, stok, dan/atau foto baru). */
  async update(id: number, data: ProdukBaru): Promise<{ ok: true; produk: Produk } | { ok: false; message: string }> {
    try {
      const { foto, ...isian } = data;
      const res = await request<{ data: Produk }>(`/api/products/${id}`, { method: "PATCH", body: JSON.stringify({ ...isian, ...(await isianFoto(foto)) }) });
      return { ok: true, produk: { ...res.data, foto: urlFoto(res.data.foto) } };
    } catch (e) {
      return { ok: false, message: e instanceof ApiError ? e.message : "Tidak dapat terhubung ke server." };
    }
  },

  async create(data: ProdukBaru): Promise<{ ok: true; produk: Produk } | { ok: false; message: string }> {
    try {
      const { foto, ...isian } = data;
      const res = await request<{ data: Produk }>("/api/products", { method: "POST", body: JSON.stringify({ ...isian, ...(await isianFoto(foto)) }) });
      return { ok: true, produk: { ...res.data, foto: urlFoto(res.data.foto) } };
    } catch (e) {
      return { ok: false, message: e instanceof ApiError ? e.message : "Tidak dapat terhubung ke server." };
    }
  },

  async remove(id: number): Promise<AuthResult> {
    try {
      return await request<AuthResult>(`/api/products/${id}`, { method: "DELETE" });
    } catch (e) {
      return { ok: false, message: e instanceof ApiError ? e.message : "Tidak dapat terhubung ke server." };
    }
  },
};