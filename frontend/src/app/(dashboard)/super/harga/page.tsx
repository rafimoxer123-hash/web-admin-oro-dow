import { Suspense } from "react";
import { PageHeader } from "@/components/ui";
import { superService } from "@/services/superService";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PriceTable } from "./components/PriceTable";

export const metadata = { title: "Harga Acuan · Pasar Oro-Oro Dowo" };

async function HargaAcuanIsi() {
  const items = await superService.getPriceRanges();

  return (
    <div className="mx-auto max-w-[1160px]">
      <PageHeader title="Harga Acuan Pasar" subtitle="Rentang harga wajar per jenis produk. Pedagang tidak dapat menyimpan harga di luar rentang ini." showDate={false} />
      <PriceTable items={items} />
    </div>
  );
}

// Data diambil dari backend (dinamis), jadi harus berada di dalam batas Suspense.
export default function HargaAcuanPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HargaAcuanIsi />
    </Suspense>
  );
}
