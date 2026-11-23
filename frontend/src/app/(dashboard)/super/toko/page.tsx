import { Suspense } from "react";
import { PageHeader } from "@/components/ui";
import { superService } from "@/services/superService";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { StoreTable } from "./components/StoreTable";

export const metadata = { title: "Kelola Toko · Pasar Oro-Oro Dowo" };

async function KelolaTokoIsi() {
  const stores = await superService.getStores();

  return (
    <div className="mx-auto max-w-[1160px]">
      <PageHeader title="Kelola Toko" subtitle="Lihat semua toko, tinjau detailnya, dan atur status verifikasinya." />
      <StoreTable stores={stores} />
    </div>
  );
}

// Data diambil dari backend (dinamis), jadi harus berada di dalam batas Suspense.
export default function KelolaTokoPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <KelolaTokoIsi />
    </Suspense>
  );
}
