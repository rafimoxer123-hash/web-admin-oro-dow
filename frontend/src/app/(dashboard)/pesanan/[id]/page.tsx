import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PaymentAutoRefresh } from "@/components/payment/PaymentAutoRefresh";
import { PageHeader } from "@/components/ui";
import { menungguPembayaran } from "@/lib/pembayaran";
import { orderService } from "@/services/orderService";
import { storeService } from "@/services/storeService";
import { CourierCard } from "./components/CourierCard";
import { OrderInfoCard } from "./components/OrderInfoCard";
import { OrderItemsCard } from "./components/OrderItemsCard";
import { PaymentDetailCard } from "./components/PaymentDetailCard";

export const metadata = { title: "Detail Pesanan · Pasar Oro-Oro Dowo" };

export default function DetailPesananPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="py-20 text-center text-sm text-muted">Memuat detail pesanan…</p>}>
      <DetailPesanan params={params} />
    </Suspense>
  );
}

async function DetailPesanan({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await orderService.getById(id);
  if (!order) notFound();

  // Nama dan blok lapak untuk ringkasan titik jemput kurir; hanya pesanan antar, dan tidak menggagalkan halaman bila gagal dimuat
  const toko = order.alamat ? await storeService.getProfile().catch(() => null) : null;
  const lapak = toko ? { nama: toko.nama, lokasi: toko.lokasi } : null;

  const items = order.rincian ?? [];

  return (
    <div className="mx-auto max-w-[1160px]">
      {/* Selama pembayaran online ditunggu, halaman dimuat ulang berkala agar status bayar langsung berubah */}
      <PaymentAutoRefresh aktif={menungguPembayaran(order)} />
      <Link href="/pesanan" className="mb-4 inline-flex items-center gap-2 text-sm text-forest-950 hover:underline">
        <ArrowLeft size={16} /> Kembali ke daftar pesanan
      </Link>
      <PageHeader title={`Detail Pesanan ${order.id}`} subtitle={`Dipesan oleh ${order.pembeli} · ${order.waktu}, ${order.tanggal}`} showDate={false} />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <OrderItemsCard items={items} total={order.total} status={order.status} />
          <OrderInfoCard order={order} />
          <CourierCard order={order} lapak={lapak} />
        </div>
        <PaymentDetailCard order={order} />
      </div>
    </div>
  );
}
