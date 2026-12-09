import { Badge, type Tone } from "@/components/ui";
import { alasanRefund } from "@/lib/pembayaran";
import { isCod } from "@/lib/paymentMethods";
import type { Pesanan, StatusBayar } from "@/types";

type StatusBayarTampil = StatusBayar | "cod" | "refund" | "batal";

const TAMPIL: Record<StatusBayarTampil, { tone: Tone; label: string }> = {
  menunggu: { tone: "gold", label: "Menunggu pembayaran" },
  berhasil: { tone: "green", label: "Lunas" },
  gagal: { tone: "red", label: "Pembayaran gagal" },
  kedaluwarsa: { tone: "gray", label: "Kedaluwarsa" },
  cod: { tone: "gray", label: "Bayar di tempat" },
  refund: { tone: "red", label: "Perlu refund" },
  batal: { tone: "gray", label: "Tidak dibayar" },
};

type DataStatusBayar = Pick<Pesanan, "metode" | "lunas" | "pembayaran" | "status">;

/**
 * Urutan penentuan: dana masuk setelah pesanan dibatalkan (perlu refund), lunas, COD yang belum dibayar, pesanan
 * dibatalkan yang belum dibayar, lalu status tagihan (tanpa catatan = menunggu). Pembayaran ganda pada pesanan yang
 * masih berjalan tetap tampil Lunas; catatannya ada di rincian pembayaran dan notifikasi.
 */
export function statusBayarTampil(pesanan: DataStatusBayar): StatusBayarTampil {
  const { metode, lunas, pembayaran } = pesanan;
  if (alasanRefund(pesanan) === "setelah_batal") return "refund";
  if (lunas) return "berhasil";
  if (isCod(metode)) return "cod";
  const status = pembayaran?.status ?? "menunggu";
  // Ditolak toko atau dibatalkan pembeli sebelum dibayar: backend menandai tagihan yang menunggu sebagai gagal, padahal
  // tidak ada pembayaran yang gagal. Tampil netral; batal karena lewat batas bayar tetap "Kedaluwarsa".
  if (pesanan.status === "Dibatalkan" && (status === "menunggu" || status === "gagal")) return "batal";
  return status;
}

/**
 * Lencana status pembayaran pesanan: menunggu, lunas, gagal, kedaluwarsa, bayar di tempat (COD), perlu refund (dana
 * masuk setelah batal), atau tidak dibayar (pesanan dibatalkan sebelum dibayar).
 */
export function StatusBayarBadge({ pesanan, className }: { pesanan: DataStatusBayar; className?: string }) {
  const { tone, label } = TAMPIL[statusBayarTampil(pesanan)];
  return (
    <Badge tone={tone} className={className}>
      {label}
    </Badge>
  );
}
