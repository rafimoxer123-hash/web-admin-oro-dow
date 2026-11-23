import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PageHeader } from "@/components/ui";
import { orderService } from "@/services/orderService";
import { OrdersView } from "./components/OrdersView";

export const metadata = { title: "Pesanan · Pasar Oro-Oro Dowo" };

async function PesananPageIsi() {
  const orders = await orderService.getPage();

  return (
    <div className="mx-auto max-w-[1160px]">
      <PageHeader title="Manajemen Pesanan Masuk" subtitle="Kelola setiap pesanan dengan cepat, dari masuk hingga selesai." />
      <OrdersView initialPage={orders} />
    </div>
  );
}

// Data diambil dari backend (dinamis), jadi harus berada di dalam batas Suspense.
export default function PesananPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PesananPageIsi />
    </Suspense>
  );
}
