/** Kontak resmi pengelola pasar. Ganti di sini bila nomornya berubah. */
export const WA_PENGELOLA = "6285741843675";
export const WA_PENGELOLA_TAMPIL = "+62 857 4184 3675";

/** Tautan WhatsApp (wa.me) dengan pesan awal yang sudah terisi; pengguna tinggal menekan kirim. */
export const tautanWa = (nomor: string, pesan: string) => `https://wa.me/${nomor}?text=${encodeURIComponent(pesan)}`;
