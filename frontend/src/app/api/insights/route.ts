import { forwardToBackend } from "@/services/forward";

// Membuat insight keuangan baru (dipanggil dari tombol "Buat insight").
export async function POST() {
  return forwardToBackend("/insights", "POST", {}, 201);
}
