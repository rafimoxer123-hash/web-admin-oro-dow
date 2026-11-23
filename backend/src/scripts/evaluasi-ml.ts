import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { gabungkanPeringkat, prediksiNiat } from "../ai/klasifikasi";
import { cariTopik } from "../ai/rag";
import { FaqModel } from "../models/faqModel";
import pool from "../db";

// Membandingkan pencarian topik FAQ: (A) BM25 saja vs (B) BM25 + model ML klasifikasi niat.
// Memakai data uji (ml/uji.csv) dan model yang dilatih HANYA dari data latih (ml/model_latih.json),
// sehingga tidak ada kebocoran data. Jalankan dari folder backend:  npm run ml:evaluasi

function bacaCsv(berkas: string): { teks: string; label: number }[] {
  const baris = fs.readFileSync(path.join(__dirname, "../../ml", berkas), "utf8").trim().split(/\r?\n/).slice(1);
  return baris.map((b) => {
    const i = b.lastIndexOf(",");
    return { teks: b.slice(0, i).replace(/^"|"$/g, "").replace(/""/g, '"'), label: Number(b.slice(i + 1)) };
  });
}

const persen = (a: number, b: number) => `${a}/${b} (${b ? ((a / b) * 100).toFixed(1) : "0"}%)`;

async function main() {
  const topik = await FaqModel.semua();
  const uji = bacaCsv("uji.csv");
  const dalam = uji.filter((u) => u.label !== 0);
  const luar = uji.filter((u) => u.label === 0);

  const hitung = (peringkat: (teks: string) => ReturnType<typeof cariTopik>) => {
    let top1 = 0, top3 = 0, ditolakSalah = 0, luarDitolak = 0;
    for (const u of dalam) {
      const h = peringkat(u.teks);
      if (h[0]?.topik.id === u.label) top1++;
      if (h.slice(0, 3).some((x) => x.topik.id === u.label)) top3++;
      if (h.length === 0) ditolakSalah++;
    }
    for (const u of luar) if (peringkat(u.teks).length === 0) luarDitolak++;
    return { top1, top3, ditolakSalah, luarDitolak };
  };

  const A = hitung((t) => cariTopik(t, topik));
  const B = hitung((t) => gabungkanPeringkat(cariTopik(t, topik), topik, prediksiNiat(t, "model_latih.json")));

  // C. Model ML saja: tebakan kelasnya langsung dipakai sebagai topik
  let mlTop1 = 0, mlLuar = 0;
  for (const u of dalam) if (prediksiNiat(u.teks, "model_latih.json")?.kelas === u.label) mlTop1++;
  for (const u of luar) if (prediksiNiat(u.teks, "model_latih.json")?.kelas === 0) mlLuar++;

  console.log(`Data uji: ${uji.length} pertanyaan (${dalam.length} sesuai topik panduan, ${luar.length} di luar panduan)\n`);
  const baris = [
    ["Metrik", "A. BM25 saja", "B. BM25 + model ML"],
    ["Topik benar di peringkat 1 (top-1)", persen(A.top1, dalam.length), persen(B.top1, dalam.length)],
    ["Topik benar masuk 3 teratas (top-3)", persen(A.top3, dalam.length), persen(B.top3, dalam.length)],
    ["Pertanyaan di luar panduan dikenali (tanpa topik)", persen(A.luarDitolak, luar.length), persen(B.luarDitolak, luar.length)],
    ["Referensi: model ML saja, topik benar di peringkat 1", "-", persen(mlTop1, dalam.length)],
    ["Referensi: model ML saja, di luar panduan dikenali", "-", persen(mlLuar, luar.length)],
    ["Pertanyaan panduan salah dianggap di luar panduan", persen(A.ditolakSalah, dalam.length), persen(B.ditolakSalah, dalam.length)],
  ];
  const lebar = [0, 1, 2].map((i) => Math.max(...baris.map((b) => b[i].length)));
  for (const b of baris) console.log(b.map((c, i) => c.padEnd(lebar[i])).join("  |  "));

  fs.writeFileSync(path.join(__dirname, "../../ml/hasil_evaluasi.json"), JSON.stringify({ jumlah_uji: uji.length, sesuai_panduan: dalam.length, di_luar_panduan: luar.length, bm25_saja: A, bm25_ml: B, ml_saja: { top1: mlTop1, luar_dikenali: mlLuar } }, null, 2));
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
