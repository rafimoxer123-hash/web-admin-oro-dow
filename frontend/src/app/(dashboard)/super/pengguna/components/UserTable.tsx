"use client";

import { FilterSelect, SearchInput } from "@/components/form";
import { Badge, btn, Card, StatusAkunBadge } from "@/components/ui";
import { FILTER_PERAN, FILTER_STATUS, useSuperUsers } from "@/hooks/useSuperUsers";
import type { PeranAkun, Pengguna } from "@/types";

const kolom = ["Nama", "Email", "Telepon", "Peran", "Toko", "Terdaftar", "Status", "Aksi"];

const tanggal = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" });
const PERAN: Record<PeranAkun, { tone: "green" | "gold" | "blue"; label: string }> = {
  superadmin: { tone: "gold", label: "Super admin" },
  admin: { tone: "blue", label: "Pengelola" },
  pedagang: { tone: "green", label: "Pedagang" },
  pembeli: { tone: "blue", label: "Pembeli" },
};

export function UserTable({ users }: { users: Pengguna[] }) {
  const { rows, query, setQuery, peran, setPeran, status, setStatus, ringkasan, ubahStatus, error } = useSuperUsers(users);

  const kartu = [
    { label: "Total akun", nilai: ringkasan.total },
    { label: "Pembeli", nilai: ringkasan.pembeli },
    { label: "Pedagang", nilai: ringkasan.pedagang },
    { label: "Menunggu verifikasi", nilai: ringkasan.menunggu },
  ];

  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kartu.map((k) => (
          <Card key={k.label} className="p-5">
            <p className="text-xs text-muted">{k.label}</p>
            <p className="mt-1 text-2xl font-semibold text-forest-950">{k.nilai}</p>
          </Card>
        ))}
      </div>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 className="text-lg font-semibold text-forest-950">Semua akun ({rows.length})</h2>
          <div className="flex flex-wrap gap-3">
            <SearchInput value={query} onChange={setQuery} placeholder="Cari nama, email, telepon, toko..." className="w-64" />
            <FilterSelect value={peran} onChange={setPeran} options={FILTER_PERAN} label="Filter peran" />
            <FilterSelect value={status} onChange={setStatus} options={FILTER_STATUS} label="Filter status" />
          </div>
        </div>

        {error && (
          <p role="alert" className="mx-5 mb-4 rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-left text-sm">
            <thead className="bg-page text-xs text-muted">
              <tr>
                {kolom.map((h) => (
                  <th key={h} className="px-5 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={kolom.length} className="px-5 py-12 text-center text-muted">
                    Tidak ada akun yang cocok.
                  </td>
                </tr>
              )}
              {rows.map((u) => (
                <tr key={u.id} className="border-t border-line">
                  <td className="px-5 py-4 font-semibold">{u.nama}</td>
                  <td className="px-5 py-4 text-xs text-muted">{u.email ?? "-"}</td>
                  <td className="px-5 py-4 text-xs">{u.telepon ?? "-"}</td>
                  <td className="px-5 py-4">
                    <Badge tone={PERAN[u.role].tone} dot={false}>
                      {PERAN[u.role].label}
                    </Badge>
                  </td>
                  <td className="px-5 py-4 text-xs">{u.toko ?? "-"}</td>
                  <td className="whitespace-nowrap px-5 py-4 text-xs text-muted">{u.terdaftarPada ? tanggal.format(new Date(u.terdaftarPada)) : "-"}</td>
                  <td className="px-5 py-4">
                    <StatusAkunBadge status={u.status} />
                  </td>
                  <td className="px-5 py-4">
                    {u.role === "superadmin" ? (
                      <span className="text-xs text-muted">Dilindungi</span>
                    ) : u.status === "ditangguhkan" ? (
                      <button className={`${btn.outline} h-9 px-4 text-xs`} onClick={() => ubahStatus(u.id, "aktif")}>
                        Aktifkan
                      </button>
                    ) : (
                      <div className="flex gap-2">
                        {u.status === "menunggu" && (
                          <button className={`${btn.primary} h-9 px-4 text-xs`} onClick={() => ubahStatus(u.id, "aktif")}>
                            Verifikasi
                          </button>
                        )}
                        <button className={`${btn.outline} h-9 px-4 text-xs text-danger`} onClick={() => ubahStatus(u.id, "ditangguhkan")}>
                          Tangguhkan
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

    </>
  );
}
