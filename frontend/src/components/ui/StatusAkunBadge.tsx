import type { StatusAkun } from "@/types";
import { Badge } from "./Badge";

const TAMPIL: Record<StatusAkun, { tone: "green" | "gold" | "red"; label: string }> = {
  aktif: { tone: "green", label: "Aktif" },
  menunggu: { tone: "gold", label: "Menunggu verifikasi" },
  ditangguhkan: { tone: "red", label: "Ditangguhkan" },
};

/** Lencana status akun/toko: aktif, menunggu verifikasi, atau ditangguhkan. */
export function StatusAkunBadge({ status }: { status: StatusAkun }) {
  const { tone, label } = TAMPIL[status];
  return <Badge tone={tone}>{label}</Badge>;
}
