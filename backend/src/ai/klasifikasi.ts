import fs from "node:fs";
import path from "node:path";
import type { HasilCari, Topik } from "./rag";

// ---------------------------------------------------------------------------------------------
// Klasifikasi niat pertanyaan: model machine learning (TF-IDF + Logistic Regression) yang dilatih
// dengan scikit-learn (lihat backend/ml/latih.py) lalu diekspor ke JSON. Inferensinya dihitung di sini
// tanpa pustaka tambahan, sehingga backend tidak membutuhkan layanan Python saat berjalan.
//
// Kelas 1..11 = id topik FAQ; kelas 0 = di luar panduan pasar.
// ---------------------------------------------------------------------------------------------

interface BerkasModel {
  kelas: number[];
  nama: Record<string, string>;
  kosakata: Record<string, number>;
  idf: number[];
  bobot: number[][];
  bias: number[];
}

export interface Prediksi {
  /** id topik FAQ (1..n) atau 0 bila di luar panduan */
  kelas: number;
  nama: string;
  /** probabilitas kelas terpilih (0–1) */
  keyakinan: number;
  /** probabilitas untuk setiap kelas (kunci = id kelas) */
  peluang: Record<number, number>;
}

/** Di bawah ambang ini, hasil model diabaikan dan pencarian kata kunci berjalan seperti biasa. */
export const AMBANG_YAKIN = 0.45;
/** Pertanyaan dianggap di luar panduan bila peluang kelas 0 sekurang-kurangnya ini. */
export const AMBANG_LUAR = 0.6;

const cache = new Map<string, BerkasModel | null>();

function muat(nama: string): BerkasModel | null {
  if (cache.has(nama)) return cache.get(nama)!;
  let model: BerkasModel | null = null;
  try {
    model = JSON.parse(fs.readFileSync(path.join(__dirname, "../../ml", nama), "utf8")) as BerkasModel;
  } catch {
    console.error(`Model klasifikasi ${nama} tidak ditemukan; jalankan "python ml/latih.py" di folder backend.`);
  }
  cache.set(nama, model);
  return model;
}

/** Sama persis dengan tokenisasi di ml/latih.py: huruf kecil, hanya a-z dan 0-9, minimal 2 karakter. */
export const tokenisasi = (teks: string) => (teks.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((t) => t.length >= 2);

/**
 * Memprediksi kelas niat sebuah pertanyaan. Mengembalikan null bila model belum ada atau tidak satu pun
 * kata pertanyaan dikenal model (artinya model tidak punya dasar untuk menebak).
 */
export function prediksiNiat(teks: string, berkas = "model.json"): Prediksi | null {
  const m = muat(berkas);
  if (!m) return null;

  const token = tokenisasi(teks);
  const fitur = [...token, ...token.slice(0, -1).map((t, i) => `${t} ${token[i + 1]}`)]; // unigram + bigram
  const tf = new Map<number, number>();
  for (const f of fitur) {
    const i = m.kosakata[f];
    if (i !== undefined) tf.set(i, (tf.get(i) ?? 0) + 1);
  }
  if (tf.size === 0) return null;

  // TF-IDF dengan sublinear tf (1 + ln tf), lalu normalisasi L2
  const nilai = new Map<number, number>();
  let norma = 0;
  for (const [i, c] of tf) {
    const v = (1 + Math.log(c)) * m.idf[i];
    nilai.set(i, v);
    norma += v * v;
  }
  norma = Math.sqrt(norma) || 1;

  // Skor linear per kelas lalu softmax
  const skor = m.bobot.map((w, k) => {
    let s = m.bias[k];
    for (const [i, v] of nilai) s += w[i] * (v / norma);
    return s;
  });
  const maks = Math.max(...skor);
  const eksp = skor.map((s) => Math.exp(s - maks));
  const jumlah = eksp.reduce((a, b) => a + b, 0);
  const peluang: Record<number, number> = {};
  let terbaik = 0;
  m.kelas.forEach((k, idx) => {
    peluang[k] = eksp[idx] / jumlah;
    if (peluang[k] > peluang[m.kelas[terbaik]]) terbaik = idx;
  });
  const kelas = m.kelas[terbaik];
  return { kelas, nama: m.nama[String(kelas)] ?? String(kelas), keyakinan: peluang[kelas], peluang };
}

/**
 * Menggabungkan peringkat pencarian kata kunci (BM25) dengan peluang dari model:
 *  - Peluang "di luar panduan" tinggi → tidak ada topik yang dikembalikan (langsung ke jawaban umum).
 *  - Selain itu skor akhir = 0,5 × skor BM25 (dinormalkan) + 0,5 × peluang topik; hasil di bawah 0,15 dibuang.
 * Model yang ragu-ragu (keyakinan < AMBANG_YAKIN) tidak mengubah apa pun.
 */
export function gabungkanPeringkat(hasilBm25: HasilCari[], semuaTopik: Topik[], p: Prediksi | null, jumlah = 3): HasilCari[] {
  if (!p || p.keyakinan < AMBANG_YAKIN) return hasilBm25;
  if (p.kelas === 0 && p.keyakinan >= AMBANG_LUAR) return [];

  const maksSkor = Math.max(...hasilBm25.map((h) => h.skor), 1e-9);
  const bm25 = new Map(hasilBm25.map((h) => [h.topik.id, h]));
  return semuaTopik
    .map((t) => {
      const h = bm25.get(t.id);
      const akhir = 0.5 * ((h?.skor ?? 0) / maksSkor) + 0.5 * (p.peluang[t.id] ?? 0);
      return { topik: t, skor: akhir, cakupan: h?.cakupan ?? Math.min(1, (p.peluang[t.id] ?? 0) * 2) } satisfies HasilCari;
    })
    .filter((h) => h.skor >= 0.15)
    .sort((a, b) => b.skor - a.skor)
    .slice(0, jumlah);
}
