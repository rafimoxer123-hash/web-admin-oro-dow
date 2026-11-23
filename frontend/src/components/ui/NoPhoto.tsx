import { ImageOff } from "lucide-react";
import { cx } from "@/lib/cn";

/** Pengganti foto bila produk/toko tidak punya foto: kotak abu-abu dengan ikon, bukan gambar karangan. */
export function NoPhoto({ className, label = "Tanpa foto" }: { className?: string; label?: string }) {
  return (
    <div role="img" aria-label={label} className={cx("grid place-items-center bg-page text-muted", className)}>
      <ImageOff size={22} />
    </div>
  );
}
