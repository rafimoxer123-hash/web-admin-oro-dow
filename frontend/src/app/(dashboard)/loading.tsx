import { PageSkeleton } from "@/components/ui/PageSkeleton";

// Ditampilkan sementara halaman mengambil data dari backend (data dinamis butuh batas Suspense).
export default function Loading() {
  return <PageSkeleton />;
}
