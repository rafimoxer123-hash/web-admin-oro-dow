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
