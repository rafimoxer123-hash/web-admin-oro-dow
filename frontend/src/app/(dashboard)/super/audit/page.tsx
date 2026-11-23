import { Suspense } from "react";
import { PageHeader } from "@/components/ui";
import { superService } from "@/services/superService";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { AuditTable } from "./components/AuditTable";

export const metadata = { title: "Log Audit · Pasar Oro-Oro Dowo" };

async function LogAuditIsi() {
  const rows = await superService.getAudit(200);

  return (
    <div className="mx-auto max-w-[1160px]">
      <PageHeader title="Log Audit" subtitle="Jejak aktivitas penting: verifikasi, penangguhan, perubahan data, dan pemakaian AI." showDate={false} />
      <AuditTable rows={rows} />
    </div>
  );
}

// Data diambil dari backend (dinamis), jadi harus berada di dalam batas Suspense.
export default function LogAuditPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LogAuditIsi />
    </Suspense>
  );
}
