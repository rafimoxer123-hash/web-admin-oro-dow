"use client";

import { useState, type FormEvent } from "react";
import { validateTokoEdit, type FieldErrors } from "@/lib/validators";
import { superClient } from "@/services/superClient";
import type { StatusAkun, TokoSuper } from "@/types";

/** Mengedit data satu toko dan mengubah statusnya (halaman detail toko untuk super admin). */
export function useStoreEditor(awal: TokoSuper) {
  const [toko, setToko] = useState(awal);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const simpan = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const data = { nama: String(d.get("nama") ?? "").trim(), pemilik: String(d.get("pemilik") ?? "").trim(), lokasi: String(d.get("lokasi") ?? "").trim(), telepon: String(d.get("telepon") ?? "").trim() };
    const salah = validateTokoEdit(data);
    setErrors(salah);
    setError(null);
    setPesan(null);
    if (Object.keys(salah).length > 0) return;

    setPending(true);
    const hasil = await superClient.ubahToko(toko.id, data);
    setPending(false);
    if (!hasil.ok) return setError(hasil.message);
    setToko((t) => ({ ...t, ...data }));
    setPesan("Data toko disimpan.");
  };

  const ubahStatus = async (status: StatusAkun) => {
    setError(null);
    setPesan(null);
    const hasil = await superClient.ubahStatusToko(toko.id, status);
    if (!hasil.ok) return setError(hasil.message);
    setToko((t) => ({ ...t, status }));
    setPesan("Status toko diperbarui.");
  };

  return { toko, errors, error, pesan, pending, simpan, ubahStatus };
}
