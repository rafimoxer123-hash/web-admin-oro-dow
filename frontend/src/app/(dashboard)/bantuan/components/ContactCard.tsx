import { Headset, Mail, MessageCircle, Phone } from "lucide-react";
import { btn, Card } from "@/components/ui";
import { tautanWa, WA_PENGELOLA, WA_PENGELOLA_TAMPIL } from "@/lib/contact";

const PESAN_AWAL = "Halo pengelola Pasar Oro-Oro Dowo, saya pedagang dan ingin bertanya tentang ";

export function ContactCard() {
  return (
    <Card className="p-6">
      <div className="flex items-center gap-4">
        <span className="grid size-12 place-items-center rounded-xl bg-forest-50 text-forest-800">
          <Headset size={22} />
        </span>
        <div>
          <h2 className="text-lg font-semibold text-forest-950">Hubungi pengelola</h2>
          <p className="text-xs text-muted">Pasar Oro-Oro Dowo</p>
        </div>
      </div>
      <p className="mt-6 text-xs leading-relaxed text-muted">Untuk pertanyaan lapak, fasilitas, atau informasi operasional pasar.</p>
      <div className="mt-5 space-y-5 border-y border-line py-5">
        <div className="flex gap-4">
          <Mail size={18} className="mt-1 text-muted" />
          <div>
            <p className="text-[11px] text-muted">Email resmi</p>
            <a href="mailto:pengelola@pasaroroorodowo.com" className="mt-0.5 block text-sm font-semibold hover:underline">
              pengelola@pasaroroorodowo.com
            </a>
          </div>
        </div>
        <div className="flex gap-4">
          <Phone size={18} className="mt-1 text-muted" />
          <div>
            <p className="text-[11px] text-muted">WhatsApp pengelola</p>
            <a href={`tel:+${WA_PENGELOLA}`} className="mt-0.5 block text-sm font-semibold hover:underline">
              {WA_PENGELOLA_TAMPIL}
            </a>
          </div>
        </div>
      </div>
      <a href={tautanWa(WA_PENGELOLA, PESAN_AWAL)} target="_blank" rel="noopener noreferrer" className={`${btn.primary} mt-5 h-12 w-full`}>
        <MessageCircle size={18} /> Hubungi via WhatsApp
      </a>
      <p className="mt-3 text-[11px] text-muted">Membuka WhatsApp dengan pesan awal yang bisa Anda ubah sebelum dikirim. Layanan 07.00–16.00 WIB.</p>
    </Card>
  );
}
