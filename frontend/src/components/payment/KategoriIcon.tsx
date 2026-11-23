import { Banknote, Landmark, Wallet } from "lucide-react";
import type { KategoriBayar } from "@/types";

const icons = {
  "E-Wallet / Instant": Wallet,
  "Transfer Bank (Virtual Account)": Landmark,
  "Tunai (COD)": Banknote,
} as const;

export function KategoriIcon({ kategori, size = 14, className }: { kategori: KategoriBayar; size?: number; className?: string }) {
  const I = icons[kategori];
  return <I size={size} className={className} aria-hidden />;
}
