import { cx } from "@/lib/cn";
import { MEREK_KURIR } from "@/lib/kurir";
import type { KodeKurir } from "@/types";

/** Penanda penyedia kurir: kotak berwarna khas dengan inisial (bukan logo). Dekoratif; nama layanan selalu tertulis di sebelahnya. */
export function CourierBrandMark({ kurir, kecil = false }: { kurir: KodeKurir; kecil?: boolean }) {
  const merek = MEREK_KURIR[kurir] ?? { nama: kurir, singkat: "?", latar: "bg-muted" };
  return (
    <span
      aria-hidden="true"
      title={merek.nama}
      className={cx("grid shrink-0 place-items-center font-bold tracking-wide text-white", kecil ? "size-6 rounded-md text-[9px]" : "size-9 rounded-lg text-[11px]", merek.latar)}
    >
      {merek.singkat}
    </span>
  );
}
