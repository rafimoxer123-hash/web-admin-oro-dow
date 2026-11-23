import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { orderService } from "@/services/orderService";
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

  const items = order.rincian ?? [];
  const subtotal = items.reduce((s, i) => s + i.qty * i.harga, 0);

  return (
    <div className="mx-auto max-w-[1160px]">
      <Link href="/pesanan" className="mb-4 inline-flex items-center gap-2 text-sm text-forest-950 hover:underline">
        <ArrowLeft size={16} /> Kembali ke daftar pesanan
      </Link>
      <PageHeader title={`Detail Pesanan ${order.id}`} subtitle={`Dipesan oleh ${order.pembeli} · ${order.waktu}, ${order.tanggal}`} showDate={false} />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <OrderItemsCard items={items} total={order.total} status={order.status} />
          <OrderInfoCard order={order} />
        </div>
        <PaymentDetailCard order={order} total={subtotal || order.total} />
      </div>
    </div>
  );
}
