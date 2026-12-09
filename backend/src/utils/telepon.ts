/**
 * Mengubah nomor seluler Indonesia ke format internasional tanpa tanda plus untuk tautan wa.me,
 * mis. "0857 4184 3675" / "+62 857 4184 3675" -> "6285741843675". Null bila bukan nomor seluler yang valid.
 */
export function nomorWa(telepon: string | null | undefined): string | null {
  if (!telepon) return null;
  const digit = telepon.replace(/[\s-]/g, "").replace(/^\+/, "");
  if (!/^\d+$/.test(digit)) return null;
  const intl = digit.startsWith("62") ? digit : digit.startsWith("0") ? `62${digit.slice(1)}` : null;
  return intl && /^628\d{8,11}$/.test(intl) ? intl : null;
}

/**
 * Nomor telepon untuk Biteship: hanya angka dengan awalan 0, mis. "+62 812-3456-7890" / "62812 3456 7890" -> "081234567890".
 * Spasi, tanda hubung, titik, dan kurung diabaikan; "+62 (0)812..." dan "812..." juga dikenali.
 * Null bila kosong atau bukan nomor Indonesia yang masuk akal (9–15 digit).
 */
export function teleponBiteship(telepon: string | null | undefined): string | null {
  if (!telepon) return null;
  const bersih = telepon.trim().replace(/[\s.()-]/g, "");
  if (!/^\+?\d+$/.test(bersih)) return null;
  const digit = bersih.replace(/^\+/, "");
  const lokal = digit.startsWith("62") ? `0${digit.slice(2).replace(/^0+/, "")}` : digit.startsWith("8") ? `0${digit}` : digit;
  return /^0[1-9]\d{7,13}$/.test(lokal) ? lokal : null;
}
