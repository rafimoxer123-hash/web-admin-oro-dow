import { ApiError, request } from "./api";

type Izin = { mode: "lokal" } | { mode: "cloud"; key: string; url: string; headers: Record<string, string> };

/** Hasil unggah: key objek di cloud, atau "lokal" bila cloud storage belum dikonfigurasi (pakai base64). */
export type HasilUnggah = { mode: "cloud"; key: string } | { mode: "lokal" };

/**
 * Mengunggah foto langsung ke cloud storage lewat presigned URL (byte foto tidak melewati server):
 * 1) minta izin ke server (tipe + ukuran) -> 2) PUT berkas ke URL bertanda tangan -> 3) kembalikan key
 * untuk dikonfirmasi ke server. XMLHttpRequest dipakai karena fetch tidak memberi progres unggah.
 */
export async function unggahKeCloud(berkas: File, onProgres?: (persen: number) => void): Promise<HasilUnggah> {
  const izin = (await request<{ data: Izin }>("/api/store/photo/presign", { method: "POST", body: JSON.stringify({ tipe: berkas.type, ukuran: berkas.size }) })).data;
  if (izin.mode === "lokal") return izin;

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", izin.url);
    // Content-Type harus sama persis dengan yang ditandatangani server
    for (const [k, v] of Object.entries(izin.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgres?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError("Unggah foto ke penyimpanan gagal. Coba lagi.", xhr.status)));
    xhr.onerror = () => reject(new ApiError("Tidak dapat terhubung ke penyimpanan foto.", 0));
    xhr.send(berkas);
  });
  return { mode: "cloud", key: izin.key };
}
