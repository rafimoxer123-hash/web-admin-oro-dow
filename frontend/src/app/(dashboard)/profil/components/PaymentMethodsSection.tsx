"use client";

import { Wallet } from "lucide-react";
import { Toggle } from "@/components/form";
import { Card } from "@/components/ui";
import { KategoriIcon } from "@/components/payment/KategoriIcon";
import { usePaymentSettings } from "@/hooks/usePaymentSettings";
import type { KelompokMetodeBayar } from "@/types";
import { SectionHead } from "./SectionHead";

interface Props {
  groups: KelompokMetodeBayar[];
  onChange: () => void;
}

export function PaymentMethodsSection({ groups, onChange }: Props) {
  const { aktif, toggle } = usePaymentSettings(groups);

  return (
    <Card className="p-6">
      <SectionHead icon={Wallet} title="Metode pembayaran diterima" desc="Pilih metode yang tersedia bagi pelanggan saat memesan di warung Anda." />
      <div className="mt-6 space-y-6">
        {groups.map((g) => (
          <div key={g.kategori}>
            <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
              <KategoriIcon kategori={g.kategori} /> {g.kategori}
            </p>
            <ul className="divide-y divide-line rounded-lg border border-line">
              {g.metode.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold">{m.nama}</p>
                    <p className="mt-0.5 text-xs text-muted">{m.deskripsi}</p>
                  </div>
                  <Toggle
                    checked={aktif[m.id]}
                    onChange={(v) => {
                      toggle(m.id, v);
                      onChange();
                    }}
                    label={`Terima ${m.nama}`}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  );
}
