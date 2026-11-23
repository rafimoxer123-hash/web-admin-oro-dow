import { kategoriDari } from "@/lib/paymentMethods";
import { KategoriIcon } from "./KategoriIcon";

/** Nama metode singkat + ikon kategorinya, untuk sel tabel. */
export function MetodeLabel({ metode }: { metode: string }) {
  const kategori = kategoriDari(metode);
  return (
    <span className="inline-flex items-center gap-1.5" title={kategori}>
      {kategori && <KategoriIcon kategori={kategori} className="text-muted" />}
      {metode}
    </span>
  );
}
