import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { notificationService } from "@/services/notificationService";
import { NotificationsView } from "./components/NotificationsView";

export const metadata = { title: "Notifikasi · Pasar Oro-Oro Dowo" };

async function NotifikasiPageIsi() {
  const notifikasi = await notificationService.getAll();

  return (
    <div className="mx-auto max-w-[1160px]">
      <NotificationsView initial={notifikasi} />
    </div>
  );
}

export default function NotifikasiPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NotifikasiPageIsi />
    </Suspense>
  );
}
