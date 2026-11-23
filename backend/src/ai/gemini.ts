// Klien tipis untuk Gemini (REST). Dipanggil hanya dari backend; kunci API tidak pernah sampai ke browser.

export class AiTidakTersedia extends Error {
  constructor(message = "Layanan AI belum dikonfigurasi.") {
    super(message);
    this.name = "AiTidakTersedia";
  }
}

const kunciGemini = () => (process.env.GEMINI_API_KEY ?? "").trim().replace(/^["']|["']$/g, "");

export const aiAktif = () => kunciGemini().length > 0;
// Model lama (mis. gemini-2.5-flash) tidak lagi tersedia untuk akun baru; ganti lewat GEMINI_MODEL bila perlu.
export const namaModel = () => process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash";

interface Permintaan {
  /** Peran dan batasan (system instruction) */
  sistem: string;
  /** Data dan pertanyaan pengguna */
  pengguna: string;
  suhu?: number;
}

/** Model cadangan bila model utama sedang sibuk (HTTP 503/429). Ganti lewat GEMINI_MODEL_CADANGAN. */
const modelCadangan = () => process.env.GEMINI_MODEL_CADANGAN?.trim() || "gemini-3.1-flash-lite";

let terakhirDipakai = "";
/** Nama model yang benar-benar menjawab pada panggilan terakhir (bisa model cadangan). */
export const modelDipakai = () => terakhirDipakai || namaModel();

/** Memanggil Gemini dan mengembalikan teks JSON mentah (belum divalidasi). */
export async function panggilGemini({ sistem, pengguna, suhu = 0.2 }: Permintaan): Promise<string> {
  const kunci = kunciGemini();
  if (!kunci) throw new AiTidakTersedia();

  const daftarModel = [...new Set([namaModel(), modelCadangan()])];
  let galat = "";
  for (const model of daftarModel) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": kunci },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sistem }] },
        contents: [{ role: "user", parts: [{ text: pengguna }] }],
        generationConfig: { temperature: suhu, responseMimeType: "application/json", maxOutputTokens: 4000 },
      }),
      signal: AbortSignal.timeout(40_000),
    });

    if (!res.ok) {
      // Sertakan alasan dari Google (tanpa kunci) agar penyebabnya terlihat di log dan di layar
      const alasan = ((await res.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message ?? "";
      galat = `Gemini menolak permintaan (HTTP ${res.status}) untuk model ${model}. ${alasan}`.trim();
      // Sibuk atau kena batas: coba model cadangan; galat lain (kunci salah, model tak ada) langsung dilaporkan
      if ((res.status === 503 || res.status === 429) && model !== daftarModel[daftarModel.length - 1]) continue;
      throw new Error(galat);
    }
    const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
    // Abaikan ringkasan "berpikir" model; ambil hanya jawaban
    const teks = body.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("");
    if (!teks) throw new Error("Gemini tidak mengembalikan jawaban.");
    terakhirDipakai = model;
    return teks;
  }
  throw new Error(galat);
}

/** Mengurai JSON dari jawaban model, termasuk bila dibungkus pagar kode ```json. */
export function uraiJson(teks: string): unknown {
  const bersih = teks.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(bersih);
}
