"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cx } from "@/lib/cn";
import { hariIniKunci, labelTanggal, NAMA_BULAN } from "@/lib/date";

interface Props {
  /** "YYYY-MM-DD", atau "" untuk semua tanggal */
  value: string;
  onChange: (kunci: string) => void;
  /** Tanggal ("YYYY-MM-DD") yang punya catatan; diberi penanda titik */
  ditandai?: ReadonlySet<string>;
  label: string;
}

const HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const pad = (n: number) => String(n).padStart(2, "0");

export function DatePicker({ value, onChange, ditandai, label }: Props) {
  const [terbuka, setTerbuka] = useState(false);
  const wadah = useRef<HTMLDivElement>(null);
  const hariIni = hariIniKunci();
  const acuan = value || hariIni;
  const [tampil, setTampil] = useState(() => ({ tahun: Number(acuan.slice(0, 4)), bulan: Number(acuan.slice(5, 7)) }));

  useEffect(() => {
    if (!terbuka) return;
    const tutup = (e: MouseEvent) => !wadah.current?.contains(e.target as Node) && setTerbuka(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setTerbuka(false);
    document.addEventListener("mousedown", tutup);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", tutup);
      document.removeEventListener("keydown", esc);
    };
  }, [terbuka]);

  const buka = () => {
    setTampil({ tahun: Number(acuan.slice(0, 4)), bulan: Number(acuan.slice(5, 7)) });
    setTerbuka((t) => !t);
  };
  const geser = (n: number) => setTampil(({ tahun, bulan }) => ({ tahun: tahun + Math.floor((bulan - 1 + n) / 12), bulan: ((bulan - 1 + n + 12) % 12) + 1 }));
  const pilih = (kunci: string) => {
    onChange(kunci);
    setTerbuka(false);
  };

  // Kisi bulan: hari pertama jatuh di kolom sesuai hari dalam pekan (Senin = 0)
  const awal = (new Date(tampil.tahun, tampil.bulan - 1, 1).getDay() + 6) % 7;
  const jumlahHari = new Date(tampil.tahun, tampil.bulan, 0).getDate();
  const sel = [...Array<number | null>(awal).fill(null), ...Array.from({ length: jumlahHari }, (_, i) => i + 1)];

  return (
    <div ref={wadah} className="relative">
      <button
        type="button"
        onClick={buka}
        aria-haspopup="dialog"
        aria-expanded={terbuka}
        aria-label={label}
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-xs font-semibold outline-none hover:bg-page focus-visible:border-forest-700"
      >
        <CalendarDays size={14} />
        {value ? labelTanggal(value) : "Semua tanggal"}
        {value === hariIni && <span className="rounded bg-forest-50 px-1.5 py-0.5 text-[10px] text-forest-700">Hari ini</span>}
        <ChevronDown size={12} />
      </button>

      {terbuka && (
        <div role="dialog" aria-label={label} className="absolute right-0 z-30 mt-2 w-[290px] rounded-xl border border-line bg-white p-4 shadow-lg">
          <div className="mb-3 grid grid-cols-2 gap-2 text-xs font-semibold">
            <button type="button" onClick={() => pilih(hariIni)} className={cx("rounded-lg border px-3 py-2 transition", value === hariIni ? "border-forest-900 bg-forest-900 text-white" : "border-line hover:bg-page")}>
              Hari ini
            </button>
            <button type="button" onClick={() => pilih("")} className={cx("rounded-lg border px-3 py-2 transition", value === "" ? "border-forest-900 bg-forest-900 text-white" : "border-line hover:bg-page")}>
              Semua tanggal
            </button>
          </div>
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => geser(-1)} aria-label="Bulan sebelumnya" className="grid size-8 place-items-center rounded-lg hover:bg-page">
              <ChevronLeft size={16} />
            </button>
            <p className="text-sm font-semibold text-forest-950">
              {NAMA_BULAN[tampil.bulan - 1]} {tampil.tahun}
            </p>
            <button type="button" onClick={() => geser(1)} aria-label="Bulan berikutnya" className="grid size-8 place-items-center rounded-lg hover:bg-page">
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-7 text-center text-[11px] text-muted">
            {HARI.map((h) => (
              <span key={h} className="py-1">
                {h}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
            {sel.map((tgl, i) => {
              if (tgl === null) return <span key={`k${i}`} />;
              const kunci = `${tampil.tahun}-${pad(tampil.bulan)}-${pad(tgl)}`;
              const dipilih = kunci === value;
              return (
                <button
                  key={kunci}
                  type="button"
                  onClick={() => pilih(kunci)}
                  aria-pressed={dipilih}
                  aria-label={labelTanggal(kunci)}
                  className={cx("relative mx-auto grid size-9 place-items-center rounded-lg transition", dipilih ? "bg-forest-900 font-semibold text-white" : "hover:bg-page", kunci === hariIni && !dipilih && "border border-forest-700 font-semibold text-forest-800")}
                >
                  {tgl}
                  {ditandai?.has(kunci) && <span className={cx("absolute bottom-1 size-1 rounded-full", dipilih ? "bg-gold-500" : "bg-gold-600")} />}
                </button>
              );
            })}
          </div>

        </div>
      )}
    </div>
  );
}
