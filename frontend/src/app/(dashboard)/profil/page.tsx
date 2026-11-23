import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PageHeader } from "@/components/ui";
import { storeService } from "@/services/storeService";
import { ProfileForm } from "./components/ProfileForm";

export const metadata = { title: "Profil Toko · Pasar Oro-Oro Dowo" };

async function ProfilPageIsi() {
  const [toko, paymentGroups] = await Promise.all([storeService.getProfile(), storeService.getPaymentMethods()]);

  return (
    <div className="mx-auto max-w-290">
      <PageHeader title="Profil Toko & Pengaturan Admin" subtitle={`Kelola informasi ${toko.nama} dan jaga keamanan akun Anda.`} showDate={false} />
      <ProfileForm toko={toko} paymentGroups={paymentGroups} />
    </div>
  );
}

// Data diambil dari backend (dinamis), jadi harus berada di dalam batas Suspense.
export default function ProfilPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProfilPageIsi />
    </Suspense>
  );
}
