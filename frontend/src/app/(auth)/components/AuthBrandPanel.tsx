import Image from "next/image";
import { Handshake, Store } from "lucide-react";

export function AuthBrandPanel() {
  return (
    <aside className="hidden flex-col bg-forest-900 px-12 py-12 text-white lg:flex">
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-forest-800 text-gold-500">
          <Store size={22} />
        </span>
        <div>
          <p className="text-[17px] font-semibold leading-tight">Pasar Oro-Oro Dowo</p>
          <p className="mt-0.5 text-[10px] uppercase tracking-wider text-white/60">Malang · Sejak 1932</p>
        </div>
      </div>

      <p className="mt-20 text-[11px] font-semibold uppercase tracking-wider text-gold-500">Pasar lokal. Peluang besar.</p>
      <h2 className="mt-4 text-[44px] font-bold leading-[1.1] tracking-tight">
        Tradisi bertemu
        <br />
        kemudahan.
      </h2>
      <p className="mt-5 max-w-md text-base leading-relaxed text-white/75">Dari lapak di Oro-Oro Dowo, hadirkan cita rasa Malang ke lebih banyak pelanggan.</p>

      <Image src="/images/pasar-ilustrasi.png" alt="Ilustrasi suasana Pasar Oro-Oro Dowo" width={524} height={400} priority className="mt-10 w-full max-w-[524px] rounded-xl object-cover" />

      <div className="mt-8 flex items-center gap-4">
        <span className="grid size-11 place-items-center rounded-xl bg-forest-800 text-gold-500">
          <Handshake size={22} />
        </span>
        <div>
          <p className="text-sm font-semibold">Dekat pasarnya, hangat pelayanannya.</p>
          <p className="mt-0.5 text-xs text-white/60">Rumah bagi 150+ pedagang lokal Malang.</p>
        </div>
      </div>

      <div className="mt-auto flex justify-between pt-10 text-xs text-white/60">
        <span>Jl. Guntur No. 20, Kota Malang</span>
        <span className="text-gold-500">Est. 1932</span>
      </div>
    </aside>
  );
}
