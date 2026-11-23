import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PageHeader } from "@/components/ui";
import { orderService } from "@/services/orderService";
import { reportService } from "@/services/reportService";
import { storeService } from "@/services/storeService";
import { FavoriteProducts } from "./components/FavoriteProducts";
import { RecentOrders } from "./components/RecentOrders";
import { SalesChart } from "./components/SalesChart";
import { StoreStatusBanner } from "./components/StoreStatusBanner";
import { SummaryCards } from "./components/SummaryCards";

export const metadata = { title: "Ringkasan · Pasar Oro-Oro Dowo" };

async function RingkasanPageIsi() {
  const [toko, dashboard, pesananBaru] = await Promise.all([storeService.getProfile(), reportService.getDashboard(), orderService.getRecent(3, "Baru")]);

  return (
    <div className="mx-auto max-w-290">
      <PageHeader title="Ringkasan Hari Ini" subtitle={`Selamat pagi, ${toko.pemilik.split(" ")[0]}. Berikut kabar ${toko.nama} hari ini.`} />
      <StoreStatusBanner toko={toko} />
      <SummaryCards ringkasan={dashboard.ringkasan} />
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <SalesChart data={dashboard.penjualan} />
        <FavoriteProducts items={dashboard.favorit} rentang={dashboard.rentangFavorit} />
      </div>
      <RecentOrders orders={pesananBaru} />
    </div>
  );
}

// Data diambil dari backend (dinamis), jadi harus berada di dalam batas Suspense.
export default function RingkasanPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RingkasanPageIsi />
    </Suspense>
  );
}
