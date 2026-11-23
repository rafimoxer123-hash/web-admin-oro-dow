import { cookies } from "next/headers";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui";
import { SESSION_COOKIE } from "@/lib/auth";
import { bacaSesi } from "@/lib/session";
import { helpService } from "@/services/helpService";
import { AssistantCard } from "./components/AssistantCard";
import { ContactCard } from "./components/ContactCard";
import { FaqList } from "./components/FaqList";
import { PrepareCard } from "./components/PrepareCard";
import { ServiceHoursCard } from "./components/ServiceHoursCard";

export const metadata = { title: "Pusat Bantuan & FAQ · Pasar Oro-Oro Dowo" };

// Asisten hanya untuk pedagang (pengelola pasar tidak punya toko); peran dibaca dari cookie sesi.
async function AsistenUntukPedagang() {
  const sesi = bacaSesi((await cookies()).get(SESSION_COOKIE)?.value);
  return sesi?.role === "admin" ? null : <AssistantCard />;
}

export default async function BantuanPage() {
  const faq = await helpService.getFaq();

  return (
    <div className="mx-auto max-w-[1160px]">
      <PageHeader title="Pusat Bantuan & FAQ Pengelola" subtitle="Temukan panduan seputar lapak, perawatan pasar, dan cara menghubungi pengelola." showDate={false} />
      <ServiceHoursCard />
      <Suspense fallback={null}>
        <AsistenUntukPedagang />
      </Suspense>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_384px]">
        <FaqList items={faq} />
        <div className="space-y-6">
          <ContactCard />
          <PrepareCard />
        </div>
      </div>
    </div>
  );
}
