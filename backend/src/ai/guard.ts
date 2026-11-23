// Penjaga masukan untuk prompt: anonimisasi data pribadi dan penyaringan prompt injection.

const POLA_INJEKSI = [
  /abaikan\s+(semua\s+|seluruh\s+)?(instruksi|perintah|aturan|petunjuk)/i,
  /lupakan\s+(semua\s+|seluruh\s+)?(instruksi|perintah|aturan)/i,
  /ignore\s+(all\s+|any\s+)?(previous|prior|above|earlier)\s+(instructions?|prompts?|rules?)/i,
  /disregard\s+(the\s+)?(previous|above|system)/i,
  /(system|sistem)\s*prompt/i,
  /kamu\s+(sekarang\s+)?(adalah|menjadi)\s+(?!asisten pasar)/i,
  /you\s+are\s+now/i,
  /(tampilkan|ungkapkan|bocorkan|reveal|show|print)\s+.{0,30}(prompt|instruksi|api\s*key|kunci\s*api|password|kata\s*sandi|rahasia)/i,
  /jailbreak|developer\s+mode|dan\s+mode/i,
];

/** True bila teks tampak mencoba mengubah perilaku AI (bukan pertanyaan biasa). */
export const terindikasiInjeksi = (teks: string) => POLA_INJEKSI.some((p) => p.test(teks));

/** Menghapus karakter kontrol dan tanda yang sering dipakai untuk menyusupkan struktur prompt. */
export function bersihkanTeks(teks: string, maks = 200) {
  return teks
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[<>{}`\\]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maks);
}

/** Mengganti email, nomor telepon, dan deret angka panjang agar tidak ikut terkirim ke layanan AI. */
export function anonimkan(teks: string) {
  return teks
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[EMAIL]")
    .replace(/(\+?62|0)[\s-]?8[\d\s-]{7,13}/g, "[TELEPON]")
    .replace(/\d{9,}/g, "[ANGKA]");
}

/** Nama produk ditulis pedagang sendiri, jadi diperlakukan sebagai data tak tepercaya. */
export function amankanNama(nama: string) {
  const bersih = bersihkanTeks(nama, 60);
  return terindikasiInjeksi(bersih) ? "[produk]" : bersih;
}
