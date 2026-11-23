"use client";

import { useState } from "react";
import { btn } from "@/components/ui";
import type { KelompokMetodeBayar, Toko } from "@/types";
import { PasswordSection } from "./PasswordSection";
import { PaymentMethodsSection } from "./PaymentMethodsSection";
import { StoreCard } from "./StoreCard";
import { StoreInfoSection } from "./StoreInfoSection";

export function ProfileForm({ toko, paymentGroups }: { toko: Toko; paymentGroups: KelompokMetodeBayar[] }) {
  const [saved, setSaved] = useState(false);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // TODO: kirim perubahan ke backend lewat storeService
        setSaved(true);
      }}
      onChange={() => setSaved(false)}
    >
      <div className="grid items-start gap-6 lg:grid-cols-[312px_1fr]">
        <StoreCard toko={toko} />
        <div className="space-y-6">
          <StoreInfoSection toko={toko} />
          <PaymentMethodsSection groups={paymentGroups} onChange={() => setSaved(false)} />
          <PasswordSection />
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold">{saved ? "Perubahan berhasil disimpan." : "Pastikan informasi toko sudah sesuai."}</p>
          <p className="mt-1 text-xs text-muted">Perubahan diterapkan setelah disimpan.</p>
        </div>
        <div className="flex gap-3">
          <button type="reset" className={`${btn.outline} px-7`}>
            Batal
          </button>
          <button type="submit" className={`${btn.primary} px-7`}>
            Simpan Perubahan
          </button>
        </div>
      </div>
    </form>
  );
}
