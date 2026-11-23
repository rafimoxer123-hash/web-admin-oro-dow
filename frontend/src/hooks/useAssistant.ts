"use client";

import { useEffect, useState, type FormEvent } from "react";
import { aiClient } from "@/services/aiClient";
import type { JawabanAsisten } from "@/types";

export interface Percakapan {
  pertanyaan: string;
  jawaban: JawabanAsisten;
}

/** Satu obrolan (seperti satu utas di Gemini): judulnya diambil dari pertanyaan pertama. */
export interface Obrolan {
  id: string;
  judul: string;
  pesan: Percakapan[];
}

const KUNCI = "asisten-obrolan-v1";
const MAKS_OBROLAN = 30;
const MAKS_PESAN = 50;

const baca = (): Obrolan[] => {
  try {
    const data = JSON.parse(localStorage.getItem(KUNCI) ?? "[]");
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
};

const simpan = (daftar: Obrolan[]) => {
  try {
    localStorage.setItem(KUNCI, JSON.stringify(daftar));
  } catch {
    // penyimpanan penuh atau diblokir: riwayat hanya bertahan selama halaman terbuka
  }
};

/** Asisten bantuan dengan riwayat obrolan di sisi kiri. Riwayat disimpan di browser ini saja. */
export function useAssistant() {
  const [pertanyaan, setPertanyaan] = useState("");
  const [obrolan, setObrolan] = useState<Obrolan[]>([]);
  const [aktifId, setAktifId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const tersimpan = baca();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- membaca penyimpanan browser hanya mungkin setelah mount
    setObrolan(tersimpan);
    if (tersimpan[0]) setAktifId(tersimpan[0].id);
  }, []);

  const ubah = (fn: (d: Obrolan[]) => Obrolan[]) =>
    setObrolan((d) => {
      const baru = fn(d).slice(0, MAKS_OBROLAN);
      simpan(baru);
      return baru;
    });

  const aktif = obrolan.find((o) => o.id === aktifId) ?? null;

  const kirim = async (e: FormEvent) => {
    e.preventDefault();
    const tanya = pertanyaan.trim();
    if (tanya.length < 3) return setError("Tulis pertanyaan minimal 3 karakter.");
    if (pending) return;

    setPending(true);
    setError(null);
    // Enam giliran terakhir di obrolan ini dikirim sebagai konteks (obrolan baru = tanpa konteks)
    const konteks = (aktif?.pesan ?? []).slice(-6).map((p) => ({ pertanyaan: p.pertanyaan, jawaban: p.jawaban.jawaban }));
    const res = await aiClient.tanya(tanya, konteks);
    setPending(false);
    if (!res.ok) return setError(res.message);

    const pesan: Percakapan = { pertanyaan: tanya, jawaban: res.data };
    if (aktif) {
      ubah((d) => d.map((o) => (o.id === aktif.id ? { ...o, pesan: [...o.pesan, pesan].slice(-MAKS_PESAN) } : o)));
    } else {
      const id = `${Date.now()}`;
      ubah((d) => [{ id, judul: tanya.length > 40 ? `${tanya.slice(0, 40)}…` : tanya, pesan: [pesan] }, ...d]);
      setAktifId(id);
    }
    setPertanyaan("");
  };

  const baru = () => {
    setAktifId(null);
    setError(null);
    setPertanyaan("");
  };

  const hapus = (id: string) => {
    ubah((d) => d.filter((o) => o.id !== id));
    if (aktifId === id) setAktifId(null);
  };

  return { pertanyaan, setPertanyaan, obrolan, aktif, aktifId, setAktifId, pending, error, kirim, baru, hapus };
}
