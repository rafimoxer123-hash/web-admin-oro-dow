import { Suspense } from "react";
import { PageHeader } from "@/components/ui";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { ReviewSummary } from "@/components/review/ReviewSummary";
import { ReviewTable } from "@/components/review/ReviewTable";
import { reviewService } from "@/services/reviewService";

export const metadata = { title: "Ulasan Toko · Pasar Oro-Oro Dowo" };

async function UlasanSuperIsi() {
  const { ringkasan, ulasan } = await reviewService.getAll();

  return (
    <div className="mx-auto max-w-[1160px]">
      <PageHeader title="Ulasan Toko" subtitle="Rating dan ulasan pembeli untuk seluruh toko di Pasar Oro-Oro Dowo." showDate={false} />
      <ReviewSummary ringkasan={ringkasan} keterangan="semua toko" />
      <ReviewTable ulasan={ulasan} tampilkanToko />
    </div>
  );
}

// Data diambil dari backend (dinamis), jadi harus berada di dalam batas Suspense.
export default function UlasanSuperPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <UlasanSuperIsi />
    </Suspense>
  );
}
