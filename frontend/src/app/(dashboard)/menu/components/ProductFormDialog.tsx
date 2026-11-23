"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Field, PhotoField } from "@/components/form";
import { btn } from "@/components/ui";
import { useHargaAcuan } from "@/hooks/useHargaAcuan";
import { rupiah } from "@/lib/format";
import { validateProdukBaru, type FieldErrors } from "@/lib/validators";
import type { ProdukBaru } from "@/services/productClient";
import type { KategoriProduk, Produk } from "@/types";

interface Props {
  kategori: readonly KategoriProduk[];
  /** Produk yang diedit; kosong/null berarti menambah produk baru */
  produk?: Produk | null;
  open: boolean;
  onClose: () => void;
  onSubmit: (data: ProdukBaru) => Promise<string | null>;
}

/** Formulir tambah/edit produk dalam dialog modal. Dibuka-tutup lewat prop `open`. */
export function ProductFormDialog({ kategori, produk, open, onClose, onSubmit }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [foto, setFoto] = useState<File | null>(null);
  const [nama, setNama] = useState("");
  const [kategoriPilih, setKategoriPilih] = useState("");
  const acuan = useHargaAcuan(nama, kategoriPilih);
  const edit = Boolean(produk);
  const labelAcuan = acuan ? `${acuan.dasar === "produk" ? acuan.untuk : `kategori ${acuan.untuk}`}` : "";

  // Sinkronkan dialog bawaan browser dengan prop `open`; setiap dibuka, mulai dari keadaan bersih
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      setFoto(null);
      setErrors({});
      setError(null);
      setNama(produk?.nama ?? "");
      setKategoriPilih(produk?.kategori ?? "");
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hanya saat dibuka/ditutup; `produk` dibaca saat dibuka
  }, [open]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const data = { nama: String(d.get("nama") ?? "").trim(), kategori: String(d.get("kategori") ?? ""), harga: Number(d.get("harga")), stok: Number(d.get("stok")) };
    const salah = validateProdukBaru(data, kategori);
    // Harga harus wajar menurut acuan pasar (server memeriksa ulang saat menyimpan)
    if (!salah.harga && acuan && (data.harga < acuan.min || data.harga > acuan.maks)) {
      salah.harga = `Harga ${data.harga > acuan.maks ? "terlalu mahal" : "terlalu murah"}. Harga wajar ${labelAcuan}: ${rupiah(acuan.min)} – ${rupiah(acuan.maks)}.`;
    }
    setErrors(salah);
    setError(null);
    if (Object.keys(salah).length > 0) return;

    setPending(true);
    const pesan = await onSubmit({ ...data, kategori: data.kategori as KategoriProduk, foto });
    setPending(false);
    if (pesan) return setError(pesan);
    onClose();
  };

  return (
    <dialog ref={dialog} onClose={onClose} className="m-auto max-h-[92vh] w-[min(92vw,480px)] overflow-y-auto rounded-2xl p-0 shadow-xl backdrop:bg-black/40">
      {/* key: isian terisi ulang setiap produk yang diedit berganti */}
      <form key={produk?.id ?? "baru"} onSubmit={submit} noValidate
        className="space-y-5 p-6"
        onChange={(e) => {
          const t = e.target as unknown as HTMLInputElement | HTMLSelectElement;
          if (t.name === "nama") setNama(t.value);
          if (t.name === "kategori") setKategoriPilih(t.value);
        }}
      >
        <div className="flex items-start justify-between">
          <h2 className="text-lg font-bold text-forest-950">{edit ? "Edit produk" : "Tambah produk"}</h2>
          <button type="button" onClick={onClose} aria-label="Tutup" className="text-muted hover:text-forest-950">
            <X size={18} />
          </button>
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}

        <Field label="Nama produk" name="nama" placeholder="Rawon daging" defaultValue={produk?.nama} error={errors.nama} />

        <div>
          <label htmlFor="kategori" className="mb-2 block text-sm font-semibold text-forest-950">
            Kategori
          </label>
          <select
            id="kategori"
            name="kategori"
            defaultValue={produk?.kategori ?? ""}
            aria-invalid={errors.kategori ? true : undefined}
            className="h-12 w-full rounded-lg border border-line bg-white px-3.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-100"
          >
            <option value="" disabled>
              Pilih kategori
            </option>
            {kategori.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {errors.kategori && (
            <p role="alert" className="mt-2 text-xs text-danger">
              {errors.kategori}
            </p>
          )}
        </div>

        <PhotoField label="Foto produk" value={foto} onChange={setFoto} awal={produk?.foto} />

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Harga (Rp)" name="harga" type="number" inputMode="numeric" min={1} placeholder="30000" defaultValue={produk?.harga} error={errors.harga} hint={acuan ? `Harga wajar ${labelAcuan}: ${rupiah(acuan.min)} – ${rupiah(acuan.maks)}` : "Pilih kategori untuk melihat harga wajar di pasar."} />
          <Field label="Stok" name="stok" type="number" inputMode="numeric" min={0} defaultValue={produk?.stok ?? 0} error={errors.stok} />
        </div>

        <div className="flex justify-end gap-3">
          <button type="button" className={btn.outline} onClick={onClose}>
            Batal
          </button>
          <button type="submit" disabled={pending} className={btn.primary}>
            {pending ? "Menyimpan…" : edit ? "Simpan perubahan" : "Simpan produk"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
