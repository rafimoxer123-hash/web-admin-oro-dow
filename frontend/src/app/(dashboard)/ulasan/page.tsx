import { Suspense } from "react";
import { PageHeader } from "@/components/ui";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { ReviewSummary } from "@/components/review/ReviewSummary";
import { ReviewTable } from "@/components/review/ReviewTable";
import { reviewService } from "@/services/reviewService";
import { storeService } from "@/services/storeService";

export const metadata = { title: "Ulasan Pembeli · Pasar Oro-Oro Dowo" };

async function UlasanIsi() {
  const [toko, { ringkasan, ulasan }] = await Promise.all([storeService.getProfile(), reviewService.getMine()]);

  return (
    <div className="mx-auto max-w-[1160px]">
      <PageHeader title="Ulasan Pembeli" subtitle={`Rating dan ulasan yang diberikan pembeli untuk ${toko.nama} lewat aplikasi mobile.`} />
      <ReviewSummary ringkasan={ringkasan} keterangan="satu pembeli satu rating" />
      <ReviewTable ulasan={ulasan} />
    </div>
  );
}

// Data diambil dari backend (dinamis), jadi harus berada di dalam batas Suspense.
export default function UlasanPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <UlasanIsi />
    </Suspense>
  );
}
