export type StatusInsight = "draf" | "disetujui" | "ditolak";

export interface RekomendasiInsight {
  judul: string;
  alasan: string;
  aksi: "restock" | "harga" | "hemat" | "promosi" | "lainnya";
  prioritas: "tinggi" | "sedang" | "rendah";
  /** 0–1 */
  keyakinan: number;
}

export interface Insight {
  id: number;
  /** "YYYY-MM" */
  periode: string | null;
  keluaran: {
    ringkasan: string;
    anomali: { judul: string; detail: string }[];
    rekomendasi: RekomendasiInsight[];
  };
  /** "gemini:<model>" atau "aturan-lokal" */
  sumber: string;
  status: StatusInsight;
  /** ISO 8601 */
  dibuatPada: string;
  /** Hanya pada insight yang baru dibuat: alasan AI tidak dipakai (null bila AI berhasil) */
  peringatan?: string | null;
}

export interface JawabanAsisten {
  terjawab: boolean;
  jawaban: string;
  sumber: { id: number; kategori: string; pertanyaan: string }[];
  mode: string;
  /** Alasan AI tidak dipakai; null bila AI berhasil */
  peringatan?: string | null;
  /** Niat pertanyaan menurut model ML klasifikasi (TF-IDF + Logistic Regression); keyakinan 0–1 */
  niat?: { nama: string; keyakinan: number } | null;
}
