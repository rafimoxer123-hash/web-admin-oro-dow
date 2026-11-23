import type { LucideIcon } from "lucide-react";

export function SectionHead({ icon: I, title, desc }: { icon: LucideIcon; title: string; desc: string }) {
  return (
    <div className="flex items-center gap-4 border-b border-line pb-5">
      <span className="grid size-11 place-items-center rounded-xl bg-forest-50 text-forest-800">
        <I size={20} />
      </span>
      <div>
        <h2 className="text-lg font-semibold text-forest-950">{title}</h2>
        <p className="mt-0.5 text-xs text-muted">{desc}</p>
      </div>
    </div>
  );
}
