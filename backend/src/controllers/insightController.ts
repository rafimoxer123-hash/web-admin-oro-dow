import type { Request, Response } from "express";
import { aiAktif, modelDipakai, panggilGemini, uraiJson } from "../ai/gemini";
import { insightAturan, kumpulkanData, promptPengguna, PROMPT_SISTEM, validasiInsight, type InsightKeluaran } from "../ai/insight";
import { HasilAiModel, type HasilAiRow } from "../models/hasilAiModel";
import { catatAudit } from "../services/audit";
import { fail, galatServer, tokoDari } from "./helpers";

const BATAS_PER_HARI = 5;

const toDto = (r: HasilAiRow) => ({
  id: r.id,
  periode: r.periode,
  keluaran: (typeof r.keluaran === "string" ? JSON.parse(r.keluaran) : r.keluaran) as InsightKeluaran,
  sumber: r.sumber,
  status: r.status,
  dibuatPada: r.dibuat_pada.toISOString(),
});

/** Meminta Gemini; mencoba sekali lagi bila keluarannya tidak lolos validasi skema. Mengembalikan alasan bila gagal. */
async function buatDenganAi(prompt: string): Promise<{ hasil: InsightKeluaran | null; galat: string | null }> {
  let galat = "Keluaran AI tidak sesuai skema.";
  for (let percobaan = 0; percobaan < 2; percobaan++) {
    try {
      const hasil = validasiInsight(uraiJson(await panggilGemini({ sistem: PROMPT_SISTEM, pengguna: prompt })));
      if (hasil) return { hasil, galat: null };
    } catch (error) {
      galat = (error as Error).message;
      console.error("Insight AI gagal:", galat);
    }
  }
  return { hasil: null, galat };
}

// GET /api/insights  → insight terbaru milik toko (atau null)
export async function terbaru(req: Request, res: Response) {
  try {
    const hasil = await HasilAiModel.insightTerbaru(tokoDari(req));
    res.json({ status: "success", data: hasil ? toDto(hasil) : null });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/insights  → membuat insight baru dari data bulan terakhir
export async function buat(req: Request, res: Response) {
  const tokoId = tokoDari(req);
  try {
    if ((await HasilAiModel.jumlahHariIni("insight", { tokoId })) >= BATAS_PER_HARI) {
      return res.status(429).json(fail(`Batas ${BATAS_PER_HARI} insight per hari sudah tercapai. Coba lagi besok.`));
    }

    const data = await kumpulkanData(tokoId);
    const ai = aiAktif() ? await buatDenganAi(promptPengguna(data)) : { hasil: null, galat: "Kunci Gemini belum diatur di backend/.env." };
    const sumber = ai.hasil ? `gemini:${modelDipakai()}` : "aturan-lokal";
    const keluaran = ai.hasil ?? insightAturan(data);

    const id = await HasilAiModel.simpan({ tokoId, userId: req.user!.id, jenis: "insight", periode: data.periode, masukan: JSON.stringify(data), keluaran, sumber });
    await catatAudit(req.user!.id, "buat_insight", "hasil_ai", id, sumber);

    // `peringatan` hanya ada pada respons pembuatan: alasan mengapa AI tidak dipakai
    res.status(201).json({ status: "success", data: { ...toDto(await HasilAiModel.ambil(id)), peringatan: ai.hasil ? null : ai.galat } });
  } catch (error) {
    galatServer(res, error);
  }
}

// PATCH /api/insights/:id/status  { "status": "disetujui" | "ditolak" }  → verifikasi manual oleh pedagang
export async function tinjau(req: Request, res: Response) {
  const id = Number(req.params.id);
  const { status } = req.body ?? {};
  if (!Number.isInteger(id) || id < 1) return res.status(400).json(fail("ID insight tidak valid."));
  if (status !== "disetujui" && status !== "ditolak") return res.status(400).json(fail("Status harus disetujui atau ditolak."));

  try {
    if (!(await HasilAiModel.tinjauInsight(id, tokoDari(req), status))) return res.status(404).json(fail("Insight tidak ditemukan."));
    await catatAudit(req.user!.id, `insight_${status}`, "hasil_ai", id);
    res.json({ status: "success", data: { id, status } });
  } catch (error) {
    galatServer(res, error);
  }
}
