import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { superService } from "@/services/superService";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { StoreDetailView } from "./StoreDetailView";

export const metadata = { title: "Detail Toko · Pasar Oro-Oro Dowo" };

async function DetailTokoIsi({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await superService.getStore(id);
  if (!detail) notFound();

  return (
    <div className="mx-auto max-w-[1160px]">
      <Link href="/super/toko" className="mb-4 inline-flex items-center gap-2 text-sm text-forest-950 hover:underline">
        <ArrowLeft size={16} /> Kembali ke daftar toko
      </Link>
      <PageHeader title={detail.toko.nama} subtitle={`Dimiliki ${detail.toko.pemilik} · ${detail.toko.lokasi}`} showDate={false} />
      <StoreDetailView detail={detail} />
    </div>
  );
}

// params dan data dinamis harus berada di dalam batas Suspense.
export default function DetailTokoPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DetailTokoIsi params={params} />
    </Suspense>
  );
}
