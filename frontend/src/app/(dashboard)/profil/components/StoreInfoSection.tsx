import { ChevronDown, Store } from "lucide-react";
import { Field } from "@/components/form";
import { Card } from "@/components/ui";
import type { Toko } from "@/types";
import { SectionHead } from "./SectionHead";
import { StoreIdentityFields } from "./StoreIdentityFields";

const input = "h-12 w-full rounded-lg border border-line bg-white px-3.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-100";
const label = "mb-2 block text-sm font-semibold text-forest-950";

function SelectBox({ id, label: aria, defaultValue, options }: { id?: string; label?: string; defaultValue: string; options: string[] }) {
  return (
    <div className="relative">
      <select id={id} aria-label={aria} defaultValue={defaultValue} className={`${input} appearance-none pr-10`}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
    </div>
  );
}

export function StoreInfoSection({ toko }: { toko: Toko }) {
  return (
    <Card className="p-6">
      <SectionHead icon={Store} title="Informasi toko" desc="Informasi ini ditampilkan kepada pelanggan di profil toko Anda." />
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <Field label="Nama Toko" name="nama" defaultValue={toko.nama} />
        <Field label="Nama Pemilik" name="pemilik" defaultValue={toko.pemilik} />
        <div>
          <label htmlFor="kategori" className={label}>
            Kategori Dagang
          </label>
          <SelectBox id="kategori" defaultValue="Makanan & Minuman" options={["Makanan & Minuman", "Sayur & Buah", "Pakaian", "Kebutuhan Rumah"]} />
        </div>
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <StoreIdentityFields toko={toko} />
      </div>
    </Card>
  );
}
