"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, Clock, Info, Motorbike, RefreshCw, TriangleAlert } from "lucide-react";
import { Badge, btn } from "@/components/ui";
import { cx } from "@/lib/cn";
import { rupiah } from "@/lib/format";
import { kunciTarif, urutkanTarif } from "@/lib/kurir";
import { ALASAN_KURIR_BELUM_BAYAR, menungguPembayaran } from "@/lib/pembayaran";
import type { HasilKurir } from "@/services/courierClient";
import type { DaftarTarifKurir, InfoKurir, LapakPenjemputan, Pesanan, TarifKurir } from "@/types";
import { CourierBrandMark } from "./CourierBrandMark";

type Langkah = "awal" | "pilih" | "konfirmasi";

interface Props {
  info: InfoKurir;
  order: Pesanan;
  lapak: LapakPenjemputan | null;
  /** Pengiriman sebelumnya gagal/dibatalkan: tombol menjadi "Panggil kurir lagi" */
  ulang: boolean;
  ambilTarif: () => Promise<HasilKurir<DaftarTarifKurir>>;
  /** Mengembalikan pesan galat, atau null bila kurir berhasil dipesan. */
  panggil: (tarif: TarifKurir) => Promise<string | null>;
  onDipesan: () => void;
}

const kotakGalat = "rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger";
const judulLangkah = "text-sm font-semibold text-forest-950 outline-none";

/** Alur memanggil kurir: tombol → pilih tarif (termurah di atas) → konfirmasi → pesan. */
export function CourierCallFlow({ info, order, lapak, ulang, ambilTarif, panggil, onDipesan }: Props) {
  const [langkah, setLangkah] = useState<Langkah>("awal");
  const [tarif, setTarif] = useState<TarifKurir[] | null>(null);
  const [memuatTarif, setMemuatTarif] = useState(false);
  const [galatTarif, setGalatTarif] = useState<string | null>(null);
  const [dipilih, setDipilih] = useState<string | null>(null);
  const [memesan, setMemesan] = useState(false);
  const [galatPesan, setGalatPesan] = useState<string | null>(null);
  const tombolPanggil = useRef<HTMLButtonElement>(null);
  const judulPilih = useRef<HTMLHeadingElement>(null);
  const judulKonfirmasi = useRef<HTMLHeadingElement>(null);
  const id = useId();

  const pilihan = tarif?.find((t) => kunciTarif(t) === dipilih) ?? null;
  const hargaTermurah = tarif && tarif.length > 0 ? tarif[0].harga : null;
  const simulasi = info.mode === "simulasi";

  /** Ganti langkah lalu pindahkan fokus ke judul langkah baru (tombol sebelumnya sudah tidak ada). */
  const pindah = (ke: Langkah) => {
    flushSync(() => setLangkah(ke));
    (ke === "awal" ? tombolPanggil : ke === "pilih" ? judulPilih : judulKonfirmasi).current?.focus();
  };

  const muatTarif = async () => {
    setMemuatTarif(true);
    setGalatTarif(null);
    const res = await ambilTarif();
    setMemuatTarif(false);
    if (!res.ok) {
      setTarif(null);
      setGalatTarif(res.message);
      return;
    }
    const urut = urutkanTarif(res.data.pilihan);
    setTarif(urut);
    // Pertahankan pilihan lama bila masih tersedia; selain itu pilih yang termurah
    setDipilih((lama) => (lama && urut.some((t) => kunciTarif(t) === lama) ? lama : urut[0] ? kunciTarif(urut[0]) : null));
  };

  const mulai = () => {
    setGalatPesan(null);
    setMemuatTarif(true);
    pindah("pilih");
    void muatTarif();
  };

  const batalPilih = () => {
    setGalatPesan(null);
    pindah("awal");
  };

  const pesan = async () => {
    if (!pilihan) return;
    setMemesan(true);
    setGalatPesan(null);
    const galat = await panggil(pilihan);
    setMemesan(false);
    if (galat) {
      setGalatPesan(galat);
      return;
    }
    onDipesan();
  };

  // Pesanan online yang belum dibayar: tombol dimatikan beserta alasannya, apa pun isi info kurir
  // (backend juga menolak). Mode nonaktif sudah dijelaskan di kepala kartu.
  if (menungguPembayaran(order) && info.mode !== "nonaktif") {
    return (
      <div className={cx("mt-5", !ulang && "rounded-lg border border-dashed border-line bg-page p-4")}>
        {!ulang && <p className="text-sm text-forest-950">Lapak tidak bisa mengantar sendiri? Panggil kurir untuk mengantar pesanan ini ke alamat pembeli.</p>}
        <button type="button" disabled aria-describedby={`${id}-belum-bayar`} className={cx(btn.primary, !ulang && "mt-4")}>
          <Motorbike size={16} aria-hidden /> {ulang ? "Panggil kurir lagi" : "Panggil kurir (GoSend / Grab)"}
        </button>
        <p id={`${id}-belum-bayar`} className="mt-3 flex items-start gap-2 text-sm text-muted">
          <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
          {ALASAN_KURIR_BELUM_BAYAR}
        </p>
      </div>
    );
  }

  // Belum boleh memanggil (pesanan belum diterima, alamat tanpa titik peta, dsb.): cukup tampilkan alasannya.
  // Mode nonaktif sudah dijelaskan di kepala kartu.
  if (!info.bisaPanggil) {
    const galat = galatPesan ?? galatTarif;
    if (!galat && (info.mode === "nonaktif" || !info.alasan)) return null;
    return (
      <div className="mt-5 space-y-3">
        {galat && (
          <p role="alert" className={kotakGalat}>
            {galat}
          </p>
        )}
        {info.mode !== "nonaktif" && info.alasan && (
          <p className="flex items-start gap-2 rounded-lg bg-page px-4 py-3 text-sm text-muted">
            <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
            {info.alasan}
          </p>
        )}
      </div>
    );
  }

  if (langkah === "konfirmasi" && pilihan) {
    return (
      <section aria-labelledby={`${id}-konfirmasi`} className="mt-5">
        <h3 ref={judulKonfirmasi} id={`${id}-konfirmasi`} tabIndex={-1} className={judulLangkah}>
          Konfirmasi pemesanan kurir
        </h3>
        <p className="mt-1 text-xs text-muted">Periksa lagi sebelum memesan. Kurir akan langsung dicari setelah Anda menekan “Pesan kurir”.</p>

        <dl className="mt-4 divide-y divide-line rounded-lg border border-line text-sm">
          <Baris label="Kurir">
            <span className="flex items-center gap-2 font-semibold text-forest-950">
              <CourierBrandMark kurir={pilihan.kurir} kecil /> {pilihan.namaLayanan}
            </span>
            <span className="mt-0.5 block text-xs text-muted">Estimasi {pilihan.estimasi}</span>
          </Baris>
          <Baris label="Ongkos kurir">
            <span className="font-semibold text-forest-950">{rupiah(pilihan.harga)}</span>
            <span className="mt-0.5 block text-xs text-muted">
              {simulasi ? "Simulasi: tidak ada saldo yang dipotong." : "Dipotong dari saldo Biteship pasar, tidak ditagihkan ke pembeli."}
            </span>
          </Baris>
          <Baris label="Dijemput di">
            <span className="font-semibold text-forest-950">Pasar Oro-Oro Dowo</span>
            <span className="mt-0.5 block text-xs text-muted">{lapak ? `${lapak.nama} · ${lapak.lokasi}` : "Lapak Anda"}</span>
          </Baris>
          <Baris label="Diantar ke">
            <span className="font-semibold text-forest-950">{order.pembeli}</span>
            <span className="mt-0.5 block text-xs text-muted">{order.alamat}</span>
            {order.catatan && <span className="mt-1 block text-xs text-muted">Catatan pembeli: {order.catatan}</span>}
          </Baris>
        </dl>

        {info.peringatanCod && (
          <div role="note" className="mt-4 flex gap-3 rounded-lg border border-gold-500/40 bg-gold-50 p-4">
            <TriangleAlert size={18} className="mt-0.5 shrink-0 text-gold-600" aria-hidden />
            <div className="text-sm text-forest-950">
              <p className="font-semibold">Kurir tidak menagih uang tunai</p>
              <p className="mt-1 text-xs leading-relaxed">
                Pesanan ini dibayar di tempat (COD) dan belum lunas, tetapi kurir hanya mengantar barang. Pastikan pembeli membayar langsung ke Anda.
              </p>
            </div>
          </div>
        )}

        {galatPesan && (
          <p role="alert" className={cx(kotakGalat, "mt-4")}>
            {galatPesan}
          </p>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button type="button" className={btn.outline} onClick={() => pindah("pilih")} disabled={memesan}>
            <ArrowLeft size={14} aria-hidden /> Kembali
          </button>
          <button type="button" className={btn.primary} onClick={pesan} disabled={memesan}>
            {memesan ? "Memesan kurir…" : `Pesan kurir · ${rupiah(pilihan.harga)}`}
          </button>
        </div>
      </section>
    );
  }

  if (langkah !== "awal") {
    return (
      <section aria-labelledby={`${id}-pilih`} className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 ref={judulPilih} id={`${id}-pilih`} tabIndex={-1} className={judulLangkah}>
            Pilih layanan kurir
          </h3>
          {tarif && !memuatTarif && (
            <button type="button" onClick={() => void muatTarif()} className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest-800 hover:underline">
              <RefreshCw size={12} aria-hidden /> Muat ulang tarif
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-muted">{simulasi ? "Tarif simulasi untuk uji coba" : "Tarif terkini dari Biteship"}, diurutkan dari yang termurah.</p>

        {memuatTarif && (
          <div role="status" className="mt-4 space-y-2">
            <span className="sr-only">Mengambil tarif kurir…</span>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-lg bg-page" />
            ))}
          </div>
        )}

        {!memuatTarif && galatTarif && (
          <div className="mt-4">
            <p role="alert" className={kotakGalat}>
              {galatTarif}
            </p>
            <button type="button" onClick={() => void muatTarif()} className={`${btn.outline} mt-3`}>
              <RefreshCw size={14} aria-hidden /> Coba lagi
            </button>
          </div>
        )}

        {!memuatTarif && tarif?.length === 0 && (
          <p role="status" className="mt-4 rounded-lg bg-page px-4 py-3 text-sm text-muted">
            Belum ada layanan GoSend atau GrabExpress yang tersedia untuk alamat ini. Coba muat ulang tarif beberapa saat lagi.
          </p>
        )}

        {!memuatTarif && tarif && tarif.length > 0 && (
          <fieldset aria-labelledby={`${id}-pilih`} className="mt-4">
            <ul className="space-y-2">
              {tarif.map((t) => {
                const kunci = kunciTarif(t);
                const terpilih = kunci === dipilih;
                return (
                  <li key={kunci}>
                    <label
                      className={cx(
                        "flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition focus-within:ring-2 focus-within:ring-forest-100",
                        terpilih ? "border-forest-700 bg-forest-50" : "border-line hover:bg-page",
                      )}
                    >
                      <input type="radio" name={`${id}-tarif`} value={kunci} checked={terpilih} onChange={() => setDipilih(kunci)} className="size-4 shrink-0 accent-forest-800" />
                      <CourierBrandMark kurir={t.kurir} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-forest-950">
                          {t.namaLayanan}
                          {t.harga === hargaTermurah && (
                            <Badge tone="green" dot={false}>
                              Termurah
                            </Badge>
                          )}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                          <Clock size={12} aria-hidden /> Estimasi {t.estimasi}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-bold text-forest-950">{rupiah(t.harga)}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button type="button" className={btn.outline} onClick={batalPilih}>
            Batal
          </button>
          <button type="button" className={btn.primary} onClick={() => pindah("konfirmasi")} disabled={!pilihan || memuatTarif}>
            Lanjut
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className={cx("mt-5", !ulang && "rounded-lg border border-dashed border-line bg-page p-4")}>
      {!ulang && <p className="text-sm text-forest-950">Lapak tidak bisa mengantar sendiri? Panggil kurir untuk mengantar pesanan ini ke alamat pembeli.</p>}
      <button ref={tombolPanggil} type="button" onClick={mulai} className={cx(btn.primary, !ulang && "mt-4")}>
        <Motorbike size={16} aria-hidden /> {ulang ? "Panggil kurir lagi" : "Panggil kurir (GoSend / Grab)"}
      </button>
    </div>
  );
}

function Baris({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[120px_1fr] sm:gap-4">
      <dt className="text-xs text-muted sm:pt-0.5">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}
