"use client";

import { useState } from "react";
import { Clock, Save } from "lucide-react";
import { Field } from "@/components/form";
import { btn } from "@/components/ui";
import { isTelepon } from "@/lib/validators";
import { storeClient } from "@/services/storeClient";
import type { Toko } from "@/types";

const input = "h-12 w-full rounded-lg border border-line bg-white px-3.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-100";

/** Identitas toko yang tampil bagi pembeli (WhatsApp, deskripsi, jam operasional). Disimpan langsung dengan tombolnya sendiri. */
export function StoreIdentityFields({ toko }: { toko: Toko }) {
  const [telepon, setTelepon] = useState(toko.telepon);
  const [deskripsi, setDeskripsi] = useState(toko.deskripsi);
  const [jamBuka, setJamBuka] = useState(toko.jamBuka);
  const [jamTutup, setJamTutup] = useState(toko.jamTutup);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);
  const [pending, setPending] = useState(false);

  const periksa = () => {
    const e: Record<string, string> = {};
    if (!isTelepon(telepon)) e.telepon = "Nomor WhatsApp tidak valid (contoh: 0812 3456 7890).";
    if (deskripsi.length > 300) e.deskripsi = "Deskripsi maksimal 300 karakter.";
    if (!jamBuka || !jamTutup) e.jam = "Isi jam buka dan jam tutup.";
    else if (jamTutup <= jamBuka) e.jam = "Jam tutup harus setelah jam buka.";
    return e;
  };

  const simpan = async () => {
    setPesan(null);
    const e = periksa();
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    setPending(true);
    const res = await storeClient.ubahInfo({ telepon: telepon.trim(), deskripsi: deskripsi.trim(), jamBuka, jamTutup });
    setPending(false);
    setPesan(res.ok ? { ok: true, teks: "Identitas toko tersimpan dan tampil bagi pembeli." } : { ok: false, teks: res.message });
  };

  return (
    <>
      <Field label="Nomor WhatsApp" name="wa" type="tel" value={telepon} onChange={(e) => setTelepon(e.target.value)} error={errors.telepon} hint="Pembeli menghubungi toko Anda lewat nomor ini." maxLength={20} />
      <div className="sm:col-span-2">
        <label htmlFor="deskripsi" className="mb-2 block text-sm font-semibold text-forest-950">
          Deskripsi Toko
        </label>
        <textarea
          id="deskripsi"
          value={deskripsi}
          onChange={(e) => setDeskripsi(e.target.value)}
          maxLength={300}
          rows={3}
          placeholder="Contoh: Rawon dan soto resep turun-temurun, dimasak setiap pagi."
          className={`${input} h-auto py-3`}
        />
        <p className="mt-1.5 text-xs text-muted">{errors.deskripsi ?? `${deskripsi.length}/300 karakter · tampil di halaman warung`}</p>
      </div>
      <div className="sm:col-span-2">
        <p className="mb-2 block text-sm font-semibold text-forest-950">Jam Operasional</p>
        <div className="grid items-center gap-3 sm:grid-cols-[1fr_1fr_auto]">
          {[
            { v: jamBuka, set: setJamBuka, l: "buka" },
            { v: jamTutup, set: setJamTutup, l: "tutup" },
          ].map((t) => (
            <label key={t.l} className="relative block">
              <Clock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input type="time" value={t.v} onChange={(e) => t.set(e.target.value)} aria-label={`Jam ${t.l}`} className={`${input} pl-10`} />
            </label>
          ))}
          <span className="text-xs text-muted">WIB</span>
        </div>
        <p className="mt-2 text-xs text-muted">{errors.jam ?? "Pembeli melihat jam ini di halaman warung."}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button type="button" onClick={simpan} disabled={pending} className={btn.soft}>
          <Save size={15} /> {pending ? "Menyimpan…" : "Simpan identitas toko"}
        </button>
        {pesan && (
          <span role={pesan.ok ? "status" : "alert"} className={`text-xs font-semibold ${pesan.ok ? "text-forest-800" : "text-danger"}`}>
            {pesan.teks}
          </span>
        )}
      </div>
    </>
  );
}
