export function nomorReferensi(metode: string, id: string) {
  const n = id.replace(/\D/g, "");
  if (metode.endsWith("VA")) return `${metode === "BCA VA" ? "39" : metode === "BRI VA" ? "88" : "89"}08 ${n} 0${n.slice(-2)}`;
  if (metode === "COD") return "Tidak ada (dibayar tunai di tempat)";
  return `PAY-${n}-${metode === "QRIS" ? "QR" : "GP"}`;
}
