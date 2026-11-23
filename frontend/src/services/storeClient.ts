import { alamatFoto, keBase64 } from "@/lib/media";
import { ApiError, request } from "./api";
import { unggahKeCloud } from "./unggahCloud";

type Hasil<T> = { ok: true; data: T } | { ok: false; message: string };

// Dipanggil dari browser (hook). Lewat route handler Next karena token ada di cookie httpOnly.
export const storeClient = {
  async ubahInfo(info: { telepon: string; deskripsi: string; jamBuka: string; jamTutup: string }): Promise<Hasil<{ telepon: string }>> {
    try {
      const res = await request<{ data: { telepon: string } }>("/api/store/info", { method: "PATCH", body: JSON.stringify(info) });
      return { ok: true, data: res.data };
    } catch (e) {
      return { ok: false, message: e instanceof ApiError ? e.message : "Tidak dapat terhubung ke server." };
    }
  },

  async unggahFoto(berkas: File, onProgres?: (persen: number) => void): Promise<Hasil<{ foto: string }>> {
    try {
      const u = await unggahKeCloud(berkas, onProgres);
      const isi = u.mode === "cloud" ? { key: u.key } : { data: await keBase64(berkas) };
      const res = await request<{ data: { foto: string } }>("/api/store/photo", { method: "POST", body: JSON.stringify(isi) });
      return { ok: true, data: { foto: alamatFoto(res.data.foto) ?? res.data.foto } };
    } catch (e) {
      return { ok: false, message: e instanceof ApiError ? e.message : "Tidak dapat terhubung ke server." };
    }
  },
};
