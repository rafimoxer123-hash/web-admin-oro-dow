import { Clock } from "lucide-react";
import { btn } from "@/components/ui";
import { cx } from "@/lib/cn";
import { KETERANGAN_MENUNGGU_BAYAR } from "@/lib/pembayaran";

/** Pengganti tombol Terima/Selesai untuk pesanan online yang belum dibayar; selalu dimatikan. */
export function MenungguBayarButton({ className }: { className?: string }) {
  return (
    <button type="button" disabled title={KETERANGAN_MENUNGGU_BAYAR} className={cx(btn.waiting, className)}>
      <Clock size={14} aria-hidden /> Menunggu pembayaran
    </button>
  );
}
