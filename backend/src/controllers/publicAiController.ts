import type { Request, Response } from "express";
import { aiAktif, modelDipakai, panggilGemini, uraiJson } from "../ai/gemini";
import { amankanNama, anonimkan, bersihkanTeks, terindikasiInjeksi } from "../ai/guard";
import { ProdukModel } from "../models/produkModel";
import { TokoModel } from "../models/tokoModel";
import { fail, galatServer } from "./helpers";

interface MenuKatalog {
  productId: number;
  name: string;
  category: string;
  price: number;
}

interface WarungKatalog {
  warungId: number;
  warungName: string;
  rating: number | null;
  jamBuka: string;
  menus: MenuKatalog[];
}

async function ambilKatalogPublik(): Promise<{ allWarungIds: Set<number>; katalog: WarungKatalog[] }> {
  const tokoList = await TokoModel.daftarPublik("");
  const allWarungIds = new Set(tokoList.map((t) => Number(t.id)));

  const katalog = await Promise.all(
    tokoList.map(async (t) => {
      const produk = await ProdukModel.aktifPublik(t.id);
      return {
        warungId: Number(t.id),
        warungName: amankanNama(t.nama),
        rating: t.rating === null ? null : Math.round(Number(t.rating) * 10) / 10,
        jamBuka: `${t.jam_buka}-${t.jam_tutup}`,
        menus: produk
          .filter((p) => Number(p.stok) > 0)
          .map((p) => ({
            productId: Number(p.id),
            name: amankanNama(String(p.nama)),
            category: String(p.kategori ?? ""),
            price: Number(p.harga),
          })),
      };
    }),
  );

  return {
    allWarungIds,
    katalog: katalog.filter((t) => t.menus.length > 0),
  };
}

// POST /api/public/ai/recommend
export async function rekomendasiAiPublik(req: Request, res: Response) {
  if (!aiAktif()) {
    return res.status(503).json(fail("GEMINI_API_KEY belum diatur di backend/.env."));
  }

  const budget = bersihkanTeks(typeof req.body?.budget === "string" ? req.body.budget : "Bebas", 40) || "Bebas";
  const taste = bersihkanTeks(typeof req.body?.taste === "string" ? req.body.taste : "Gurih & Kenyang", 40) || "Gurih & Kenyang";
  const noteRaw = typeof req.body?.note === "string" ? req.body.note : "";
  const note = anonimkan(bersihkanTeks(noteRaw, 200));

  if (note && terindikasiInjeksi(note)) {
    return res.status(400).json(fail("Catatan tidak dapat diproses."));
  }

  try {
    const { katalog } = await ambilKatalogPublik();
    if (katalog.length === 0) {
      return res.json({
        status: "ok",
        data: {
          source: `Gemini (${modelDipakai()})`,
          summary: "Belum ada menu tersedia saat ini.",
          recommendations: [],
        },
      });
    }

    // Peta validasi untuk memastikan ID hasil Gemini benar-benar ada di katalog
    const validMenuKeys = new Set<string>();
    for (const w of katalog) {
      for (const m of w.menus) {
        validMenuKeys.add(`${w.warungId}:${m.productId}`);
      }
    }

    const sistem = `Kamu adalah Asisten Kuliner Pasar Oro-Oro Dowo Malang.
Tugasmu memilih maksimal 3 menu TERBAIK untuk pembeli HANYA dari katalog JSON yang diberikan.
Aturan ketat:
- Utamakan kesesuaian anggaran (${budget}), selera (${taste}), dan catatan pengguna bila ada.
- DILARANG mengarang warungId atau productId yang tidak ada di katalog.
- Balas HANYA JSON valid dengan struktur:
{
  "summary": "1 kalimat ringkas kenapa pilihan ini cocok",
  "recommendations": [
    { "warungId": number, "productId": number, "aiReason": "1 kalimat alasan singkat" }
  ]
}`;

    const pengguna = `Anggaran: ${budget}\nSelera: ${taste}\nCatatan tambahan: ${note || "-"}\nKatalog:\n${JSON.stringify(katalog)}`;
    const mentah = await panggilGemini({ sistem, pengguna, suhu: 0.35 });
    const parsed = uraiJson(mentah) as {
      summary?: unknown;
      recommendations?: unknown[];
    };

    const recommendations = Array.isArray(parsed?.recommendations)
      ? parsed.recommendations
          .filter((item): item is { warungId: number; productId: number; aiReason?: unknown } => {
            if (!item || typeof item !== "object") return false;
            const candidate = item as { warungId?: unknown; productId?: unknown };
            if (typeof candidate.warungId !== "number" || typeof candidate.productId !== "number") return false;
            return validMenuKeys.has(`${candidate.warungId}:${candidate.productId}`);
          })
          .slice(0, 3)
          .map((item) => ({
            warungId: item.warungId,
            productId: item.productId,
            aiReason:
              typeof item.aiReason === "string" && item.aiReason.trim().length > 0
                ? item.aiReason.trim()
                : "Direkomendasikan AI sesuai pilihan anggaran dan seleramu.",
          }))
      : [];

    res.json({
      status: "ok",
      data: {
        source: `Gemini (${modelDipakai()})`,
        summary: typeof parsed?.summary === "string" && parsed.summary.trim() ? parsed.summary.trim() : null,
        recommendations,
      },
    });
  } catch (error) {
    galatServer(res, error);
  }
}

// POST /api/public/ai/search
export async function pencarianAiPublik(req: Request, res: Response) {
  if (!aiAktif()) {
    return res.status(503).json(fail("GEMINI_API_KEY belum diatur di backend/.env."));
  }

  const query = anonimkan(bersihkanTeks(typeof req.body?.query === "string" ? req.body.query : "", 150));
  if (!query) {
    return res.status(400).json(fail("Kata kunci pencarian tidak boleh kosong."));
  }
  if (terindikasiInjeksi(query)) {
    return res.status(400).json(fail("Pencarian tidak dapat diproses."));
  }

  try {
    const { allWarungIds, katalog } = await ambilKatalogPublik();
    if (katalog.length === 0) {
      return res.json({
        status: "ok",
        data: {
          warungIds: [],
          aiBadgeText: `Hasil AI: "${query}"`,
          aiExplanation: "Belum ada warung dengan menu tersedia saat ini.",
        },
      });
    }

    const sistem = `Kamu adalah mesin pencari kuliner cerdas Pasar Oro-Oro Dowo Malang.
Pahami maksud pencarian pengguna (misalnya: harga hemat/murah, sarapan pagi, jajanan manis, kopi/nongkrong, pedas/gurih, atau nama makanan/warung) dan cocokan dengan katalog JSON.
Aturan ketat:
- Urutkan warungIds dari yang paling relevan.
- DILARANG mengarang warungId yang tidak ada di katalog.
- Balas HANYA JSON valid dengan struktur:
{
  "warungIds": [number],
  "aiBadgeText": "Judul singkat hasil AI (maks 6 kata)",
  "aiExplanation": "1 kalimat penjelasan kenapa warung tersebut cocok"
}`;

    const pengguna = `Pencarian pengguna: "${query}"\nKatalog:\n${JSON.stringify(katalog)}`;
    const mentah = await panggilGemini({ sistem, pengguna, suhu: 0.2 });
    const parsed = uraiJson(mentah) as {
      warungIds?: unknown[];
      aiBadgeText?: unknown;
      aiExplanation?: unknown;
    };

    const seen = new Set<number>();
    const warungIds: number[] = [];
    if (Array.isArray(parsed?.warungIds)) {
      for (const id of parsed.warungIds) {
        if (typeof id === "number" && allWarungIds.has(id) && !seen.has(id)) {
          seen.add(id);
          warungIds.push(id);
        }
      }
    }

    res.json({
      status: "ok",
      data: {
        warungIds,
        aiBadgeText:
          typeof parsed?.aiBadgeText === "string" && parsed.aiBadgeText.trim()
            ? parsed.aiBadgeText.trim()
            : `Hasil AI: "${query}"`,
        aiExplanation:
          typeof parsed?.aiExplanation === "string" && parsed.aiExplanation.trim()
            ? parsed.aiExplanation.trim()
            : `Ditemukan ${warungIds.length} warung yang cocok dengan pencarianmu.`,
      },
    });
  } catch (error) {
    galatServer(res, error);
  }
}
