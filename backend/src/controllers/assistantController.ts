import type { Request, Response } from "express";
import { aiAktif, modelDipakai, panggilGemini, uraiJson } from "../ai/gemini";
import { anonimkan, bersihkanTeks, terindikasiInjeksi } from "../ai/guard";
import { gabungkanPeringkat, prediksiNiat } from "../ai/klasifikasi";
import { cariTopik, type Giliran, jawabanLokal, PESAN_TIDAK_TAHU, PROMPT_SISTEM, PROMPT_UMUM, promptPengguna, promptUmum, validasiJawaban, validasiUmum, type JawabanAsisten } from "../ai/rag";
import { FaqModel } from "../models/faqModel";
import { HasilAiModel } from "../models/hasilAiModel";
import { catatAudit } from "../services/audit";
import { fail, galatServer } from "./helpers";

const BATAS_PER_HARI = 30;
const MAKS_GILIRAN = 6;

/** Riwayat dari klien dianggap tidak tepercaya: dibatasi jumlah dan panjangnya, dibersihkan, dan diperiksa injeksi. */
function bacaRiwayat(mentah: unknown): Giliran[] {
  if (!Array.isArray(mentah)) return [];
  const hasil: Giliran[] = [];
  for (const g of mentah.slice(-MAKS_GILIRAN)) {
    if (typeof g?.pertanyaan !== "string" || typeof g?.jawaban !== "string") continue;
    const pertanyaan = anonimkan(bersihkanTeks(g.pertanyaan, 300));
    const jawaban = anonimkan(bersihkanTeks(g.jawaban, 600));
    if (pertanyaan.length < 3 || !jawaban || terindikasiInjeksi(pertanyaan) || terindikasiInjeksi(jawaban)) continue;
    hasil.push({ pertanyaan, jawaban });
  }
  return hasil;
}

// POST /api/assistant/ask  { "pertanyaan": "Bagaimana cara melaporkan fasilitas rusak?" }
export async function tanya(req: Request, res: Response) {
  const mentah = typeof req.body?.pertanyaan === "string" ? req.body.pertanyaan : "";
  const pertanyaan = bersihkanTeks(mentah, 300);
  if (pertanyaan.length < 3) return res.status(400).json(fail("Tulis pertanyaan minimal 3 karakter."));

  try {
    const { id: userId, tokoId } = req.user!;

    // Filter prompt injection: ditolak sebelum menyentuh model, dan dicatat di audit
    if (terindikasiInjeksi(pertanyaan)) {
      await catatAudit(userId, "asisten_ditolak", "hasil_ai", null, "terindikasi prompt injection");
      return res.status(400).json(fail("Pertanyaan tidak dapat diproses. Tanyakan hal seputar bantuan pasar."));
    }

    if ((await HasilAiModel.jumlahHariIni("faq", { userId })) >= BATAS_PER_HARI) {
      return res.status(429).json(fail(`Batas ${BATAS_PER_HARI} pertanyaan per hari sudah tercapai.`));
    }

    const bersih = anonimkan(pertanyaan);
    const riwayat = bacaRiwayat(req.body?.riwayat);
    const topik = await FaqModel.semua();
    // Pertanyaan lanjutan sering singkat ("langkahnya?"): cari topik memakai pertanyaan sebelumnya juga
    const teksCari = riwayat.length > 0 ? `${riwayat[riwayat.length - 1].pertanyaan} ${bersih}` : bersih;
    // Model ML (TF-IDF + Logistic Regression) menebak niat pertanyaan; hasilnya digabung dengan peringkat BM25
    const niat = prediksiNiat(teksCari);
    const hasilCari = gabungkanPeringkat(cariTopik(teksCari, topik), topik, niat);

    let jawaban: JawabanAsisten | null = null;
    let sumber = "pencarian-lokal";
    let peringatan: string | null = aiAktif() ? null : "Kunci Gemini belum diatur di backend/.env.";
    if (aiAktif() && hasilCari.length > 0) {
      try {
        const konteks = hasilCari.map((h) => h.topik);
        jawaban = validasiJawaban(uraiJson(await panggilGemini({ sistem: PROMPT_SISTEM, pengguna: promptPengguna(bersih, konteks, riwayat) })), konteks.map((t) => t.id));
        if (jawaban) {
          sumber = `gemini:${modelDipakai()}`;
          peringatan = null;
        } else {
          peringatan = "Keluaran AI tidak sesuai skema.";
        }
      } catch (error) {
        peringatan = (error as Error).message;
        console.error("Asisten AI gagal:", peringatan);
      }
    }
    // Tidak ada di panduan: Gemini menjawab secara umum, dengan label bahwa itu bukan panduan resmi
    if (aiAktif() && (!jawaban || !jawaban.terjawab)) {
      try {
        const umum = validasiUmum(uraiJson(await panggilGemini({ sistem: PROMPT_UMUM, pengguna: promptUmum(bersih, riwayat), suhu: 0.5 })));
        if (umum) {
          jawaban = umum;
          sumber = `gemini-umum:${modelDipakai()}`;
          peringatan = null;
        }
      } catch (error) {
        peringatan = (error as Error).message;
        console.error("Asisten AI (umum) gagal:", peringatan);
      }
    }
    jawaban ??= hasilCari.length > 0 ? jawabanLokal(hasilCari) : { terjawab: false, jawaban: PESAN_TIDAK_TAHU, idSumber: [] };

    const id = await HasilAiModel.simpan({ tokoId: tokoId ?? 0, userId, jenis: "faq", masukan: bersih, keluaran: jawaban, sumber });
    await catatAudit(userId, "tanya_asisten", "hasil_ai", id, niat ? `${sumber}; niat=${niat.nama} (${Math.round(niat.keyakinan * 100)}%)` : sumber);

    const rujukan = topik.filter((t) => jawaban!.idSumber.includes(t.id)).map((t) => ({ id: t.id, kategori: t.kategori, pertanyaan: t.pertanyaan }));
    res.json({ status: "success", data: { terjawab: jawaban.terjawab, jawaban: jawaban.jawaban, sumber: rujukan, mode: sumber, peringatan, niat: niat ? { nama: niat.nama, keyakinan: Math.round(niat.keyakinan * 100) / 100 } : null } });
  } catch (error) {
    galatServer(res, error);
  }
}
