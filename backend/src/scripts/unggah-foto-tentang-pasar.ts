import "dotenv/config";
import { createHash } from "node:crypto";
import type { UploadApiResponse } from "cloudinary";
import cloudinary from "../services/cloudinary";
import { jenisGambar } from "../services/upload";

// Menyimpan foto halaman "Tentang Pasar" aplikasi pembeli di Cloudinary.
// Foto diunduh dari Wikimedia Commons (lebar 960 px, berlisensi bebas) lalu
// diunggah ke folder pasar-oro-oro-dowo/tentang-pasar dengan public ID tetap
// (= id foto di aplikasi), jadi aman dijalankan ulang: foto lama ditimpa.
// Data atribusi (fotografer, lisensi, sumber) ikut disimpan sebagai metadata.
//
// Jalankan: npm run foto:tentang-pasar
// Aplikasi memuat foto dari https://res.cloudinary.com/<cloud>/image/upload/
// c_limit,q_auto,w_500|w_960/pasar-oro-oro-dowo/tentang-pasar/<id>.jpg

const FOLDER = "pasar-oro-oro-dowo/tentang-pasar";
const LEBAR_UNDUH = 960;
const USER_AGENT = "PasarOroOroDowoBackend/1.0 (skrip unggah foto Tentang Pasar)";

type Foto = { id: string; berkas: string; fotografer: string; lisensi: string };

/** Sama dengan TentangPasarContent di aplikasi pembeli (id = nama berkas di Cloudinary). */
const FOTO: Foto[] = [
  { id: "lorong-kuliner", berkas: "Pasar Oro-Oro Dowo 16 20251207.jpg", fotografer: "Justayals", lisensi: "CC BY 4.0" },
  { id: "minggu-pagi", berkas: "Pasar Oro-Oro Dowo 00 20251207.jpg", fotografer: "Fishynila", lisensi: "CC0" },
  { id: "lapak-sayur", berkas: "Pasar Oro-Oro Dowo 02 20251207.jpg", fotografer: "Kanzcech", lisensi: "CC BY 4.0" },
  { id: "lapak-buah", berkas: "Pasar Oro-oro Dowo 35 20251217.jpg", fotografer: "Rafliyan18", lisensi: "CC BY 4.0" },
  { id: "warung-tahu-telur", berkas: "Pasar Oro-Oro Dowo 03 20251207.jpg", fotografer: "Sizzling Tea", lisensi: "CC BY 4.0" },
  { id: "pasar-2018", berkas: "Pasar Oro Oro Dowo 2.jpg", fotografer: "Christophe95", lisensi: "CC BY-SA 4.0" },
  {
    id: "pos-jaga-kitlv",
    berkas: "Wachthuisje aan de Oro Oro-Dowo te Malang, KITLV 43018.tif",
    fotografer: "Anonim, koleksi KITLV",
    lisensi: "CC BY 4.0",
  },
  { id: "dalam-pasar", berkas: "Pasar Oro-Oro Dowo 04 20251207.jpg", fotografer: "Sizzling Tea", lisensi: "CC BY 4.0" },
  { id: "kue-lumpur", berkas: "Pasar Oro-oro Dowo 21 20251207.jpg", fotografer: "Intannx6424", lisensi: "CC BY 4.0" },
  { id: "bakso-goreng", berkas: "Pasar Oro-Oro Dowo 17 20251207.jpg", fotografer: "Mohan Kurnia", lisensi: "CC BY 4.0" },
  { id: "bikang", berkas: "Pasar Oro-Oro Dowo 19 20251207.jpg", fotografer: "Mandai Imut", lisensi: "CC BY 4.0" },
  { id: "lapak-jajanan", berkas: "Pasar Oro-Oro Dowo 01 20251207.jpg", fotografer: "Kanzcech", lisensi: "CC BY 4.0" },
  { id: "pintu-masuk", berkas: "Pasar Oro-Oro Dowo 08 20251207.jpg", fotografer: "Esdurian", lisensi: "CC BY 4.0" },
];

const tidur = (ms: number) => new Promise((selesai) => setTimeout(selesai, ms));

/** Halaman berkas di Wikimedia Commons. */
function halamanCommons(berkas: string): string {
  return `https://commons.wikimedia.org/wiki/File:${berkas.replace(/ /g, "_")}`;
}

/**
 * URL gambar mini Commons. Path-nya memakai hash MD5 nama berkas; lebar harus
 * lebar standar Commons (mis. 500 atau 960), lebar lain ditolak servernya.
 * Berkas TIFF disajikan sebagai JPEG halaman pertama.
 */
function urlGambarMini(berkas: string, lebar: number): string {
  const nama = berkas.replace(/ /g, "_");
  const md5 = createHash("md5").update(nama, "utf8").digest("hex");
  const nm = encodeURIComponent(nama);
  const mini = /\.tiff?$/i.test(nama) ? `lossy-page1-${lebar}px-${nm}.jpg` : `${lebar}px-${nm}`;
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${md5[0]}/${md5.slice(0, 2)}/${nm}/${mini}`;
}

async function unduh(url: string): Promise<Buffer> {
  for (let percobaan = 1; percobaan <= 4; percobaan++) {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (res.status === 429) {
      const tunggu = Number(res.headers.get("retry-after") ?? 10);
      console.log(`  dibatasi Wikimedia (429), menunggu ${tunggu} detik...`);
      await tidur(tunggu * 1000);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} saat mengunduh ${url}`);
    return Buffer.from(await res.arrayBuffer());
  }
  throw new Error(`terus dibatasi Wikimedia: ${url}`);
}

function unggah(isi: Buffer, foto: Foto): Promise<UploadApiResponse> {
  return new Promise((selesai, gagal) => {
    const aliran = cloudinary.uploader.upload_stream(
      {
        folder: FOLDER,
        public_id: foto.id,
        overwrite: true,
        invalidate: true,
        resource_type: "image",
        tags: ["tentang-pasar", "wikimedia-commons"],
        context: {
          title: foto.berkas,
          author: foto.fotografer,
          license: foto.lisensi,
          source: halamanCommons(foto.berkas),
        },
        // Ukuran yang dipakai aplikasi dibuat sekarang agar tampilan pertama cepat
        eager: [
          { crop: "limit", width: 500, quality: "auto" },
          { crop: "limit", width: 960, quality: "auto" },
        ],
      },
      (error, hasil) => {
        if (error || !hasil) return gagal(error ?? new Error("Cloudinary tidak mengembalikan hasil."));
        selesai(hasil);
      },
    );
    aliran.end(isi);
  });
}

async function main() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error("CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, dan CLOUDINARY_API_SECRET harus diisi di backend/.env.");
  }

  console.log(`Mengunggah ${FOTO.length} foto ke Cloudinary (${CLOUDINARY_CLOUD_NAME}), folder ${FOLDER}`);
  let gagal = 0;
  for (const foto of FOTO) {
    try {
      await tidur(700); // sopan terhadap server Wikimedia
      const isi = await unduh(urlGambarMini(foto.berkas, LEBAR_UNDUH));
      if (jenisGambar(isi) !== "jpg") throw new Error("berkas yang diunduh bukan JPEG");
      const hasil = await unggah(isi, foto);
      console.log(
        `OK    ${foto.id.padEnd(18)} ${hasil.width}x${hasil.height}  ${Math.round(hasil.bytes / 1024)} KB  ${hasil.public_id}`,
      );
    } catch (err) {
      gagal++;
      console.error(`GAGAL ${foto.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (gagal > 0) {
    console.error(`${gagal} foto gagal. Jalankan ulang skrip ini; foto yang sudah berhasil akan ditimpa.`);
    process.exitCode = 1;
  } else {
    console.log("Selesai. Semua foto tersimpan di Cloudinary.");
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
