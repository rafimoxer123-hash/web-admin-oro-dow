import { Landmark } from "lucide-react";

// Portal Pengelola: tampilan sengaja berbeda dari login pedagang (gelap, tanpa ilustrasi) agar tidak tertukar.
export default function PengelolaLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-forest-950 px-4 py-10 text-white sm:px-6">
      <header className="mx-auto flex w-full max-w-[460px] items-center gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-forest-800 text-gold-500">
          <Landmark size={22} />
        </span>
        <div>
          <p className="text-[17px] font-semibold leading-tight">Pasar Oro-Oro Dowo</p>
          <p className="mt-0.5 text-[10px] uppercase tracking-wider text-white/60">Pengelolaan pasar</p>
        </div>
      </header>

      <main className="mx-auto flex w-full flex-1 items-center justify-center">{children}</main>

      <footer className="mx-auto w-full max-w-[460px] text-center text-xs text-white/50">© 2026 Pasar Oro-Oro Dowo · Akses terbatas untuk staf pengelola</footer>
    </div>
  );
}
