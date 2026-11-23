import { Suspense } from "react";
import { PageHeader } from "@/components/ui";
import { superService } from "@/services/superService";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { UserTable } from "./components/UserTable";

export const metadata = { title: "Kelola Akun · Pasar Oro-Oro Dowo" };

async function KelolaAkunIsi() {
  const users = await superService.getUsers();

  return (
    <div className="mx-auto max-w-[1160px]">
      <PageHeader title="Kelola Akun" subtitle="Daftar semua pengguna yang sudah mendaftar: pembeli, pedagang, pengelola pasar, dan super admin. Tangguhkan atau aktifkan kembali akun yang bermasalah." />
      <UserTable users={users} />
    </div>
  );
}

// Data diambil dari backend (dinamis), jadi harus berada di dalam batas Suspense.
export default function KelolaAkunPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <KelolaAkunIsi />
    </Suspense>
  );
}
