import { Camera, FileText, Store } from "lucide-react";
import { Card } from "@/components/ui";

const langkah = [
  { icon: Store, t: "Identitas toko", d: "Nama toko dan blok atau nomor lapak." },
  { icon: FileText, t: "Ringkasan kebutuhan", d: "Jelaskan pertanyaan atau kendala Anda." },
  { icon: Camera, t: "Foto pendukung", d: "Jika ada, sertakan foto dan lokasi kejadian." },
];

export function PrepareCard() {
  return (
    <Card className="border-gold-100 bg-gold-50 p-6">
      <h2 className="font-semibold text-forest-950">Siapkan sebelum menghubungi</h2>
      <ul className="mt-4 space-y-4">
        {langkah.map(({ icon: I, t, d }) => (
          <li key={t} className="flex gap-3">
            <I size={16} className="mt-0.5 text-gold-600" />
            <div>
              <p className="text-sm font-semibold">{t}</p>
              <p className="mt-0.5 text-xs text-muted">{d}</p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
