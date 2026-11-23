const labelRupiah = (n: number) => {
  if (n === 0) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toString().replace(".", ",")} jt`;
  return `${(n / 1000).toString().replace(".", ",")} rb`;
};

/** Skala sumbu Y: kelipatan "bulat" sehingga ada paling banyak 4 garis di atas nol. */
export function skala(nilaiMax: number) {
  for (let pangkat = 10_000; ; pangkat *= 10) {
    for (const k of [1, 2, 2.5, 5]) {
      const langkah = pangkat * k;
      const jumlah = Math.max(1, Math.ceil(nilaiMax / langkah));
      if (jumlah <= 4) return { max: langkah * jumlah, sumbuY: Array.from({ length: jumlah + 1 }, (_, i) => labelRupiah(langkah * (jumlah - i))) };
    }
  }
}

/** Perubahan persen terhadap periode sebelumnya; null bila periode sebelumnya 0 (tidak bisa dibandingkan). */
export const perubahanPersen = (sekarang: number, sebelumnya: number) => (sebelumnya > 0 ? Math.round(((sekarang - sebelumnya) / sebelumnya) * 1000) / 10 : null);
