import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PageHeader } from "@/components/ui";
import { merchantService } from "@/services/merchantService";
import { MerchantTable } from "./components/MerchantTable";

export const metadata = { title: "Pedagang Terdaftar · Pasar Oro-Oro Dowo" };

async function PedagangPageIsi() {
  const merchants = await merchantService.getAll();

  return (
    <div className="mx-auto max-w-290">
      <PageHeader title="Pedagang Terdaftar" subtitle="Daftar toko dan pedagang yang mendaftar di Pasar Oro-Oro Dowo." />
      <MerchantTable merchants={merchants} />
    </div>
  );
}

// Data diambil dari backend (dinamis), jadi harus berada di dalam batas Suspense.
export default function PedagangPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PedagangPageIsi />
    </Suspense>
  );
}
