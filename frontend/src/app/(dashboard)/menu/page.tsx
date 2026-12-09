import { Suspense } from "react";
import { connection } from "next/server";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PageHeader } from "@/components/ui";
import { productService } from "@/services/productService";
import { storeService } from "@/services/storeService";
import { MenuView } from "./components/MenuView";
import { ProductStats } from "./components/ProductStats";

export const metadata = { title: "Kelola Menu · Pasar Oro-Oro Dowo" };

async function MenuPageIsi() {
  await connection();
  const [toko, products, stats] = await Promise.all([storeService.getProfile(), productService.getPage({ page: 1, limit: 8 }), productService.getStats()]);

  return (
    <div className="mx-auto max-w-290">
      <PageHeader title="Kelola Menu & Produk" subtitle={`Etalase cita rasa \${toko.nama}. Perbarui menu, harga, dan stok Anda.`} />
      <ProductStats stats={stats} />
      <MenuView initialPage={products} jumlahPerKategori={stats.perKategori} />
    </div>
  );
}

// Data diambil dari backend (dinamis), jadi harus berada di dalam batas Suspense.
export default function MenuPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MenuPageIsi />
    </Suspense>
  );
}