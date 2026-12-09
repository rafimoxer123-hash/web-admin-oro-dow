"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { btn } from "@/components/ui";
import { MAKS_ALASAN_BATAL } from "@/lib/kurir";

/** Tombol merah untuk aksi yang tidak bisa diurungkan. */
const tombolBahaya =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-danger px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger disabled:cursor-not-allowed disabled:opacity-70";

interface Props {
  namaLayanan: string;
  /**
   * false bila kurir sudah mengambil pesanan (status terbaru dari server/polling) selagi dialog
   * terbuka: tombol pembatalan disembunyikan dan hanya tombol tutup yang tersisa.
   */
  masihBisaDibatalkan: boolean;
  onClose: () => void;
  /** Mengembalikan pesan galat, atau null bila kurir berhasil dibatalkan. */
  onConfirm: (alasan: string) => Promise<string | null>;
}

/**
 * Konfirmasi pembatalan kurir dengan alasan opsional. Dipasang saat dibuka dan dilepas saat ditutup,
 * jadi isiannya selalu mulai bersih. Dialog bawaan browser: fokus terkunci di dalam, Esc menutup,
 * dan fokus kembali ke tombol pembuka setelah ditutup.
 */
export function CancelCourierDialog({ namaLayanan, masihBisaDibatalkan, onClose, onConfirm }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const isian = useRef<HTMLTextAreaElement>(null);
  const [alasan, setAlasan] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    isian.current?.focus();
  }, []);

  const kirim = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    const pesan = await onConfirm(alasan);
    setPending(false);
    if (pesan) return setError(pesan);
    dialog.current?.close();
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      // Jangan tutup lewat Esc selagi permintaan pembatalan masih berjalan
      onCancel={(e) => {
        if (pending) e.preventDefault();
      }}
      aria-labelledby={`${id}-judul`}
      aria-describedby={`${id}-ket`}
      className="m-auto w-[min(92vw,440px)] rounded-2xl p-0 shadow-xl backdrop:bg-black/40"
    >
      <form onSubmit={kirim} className="space-y-5 p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id={`${id}-judul`} className="text-lg font-bold text-forest-950">
            Batalkan kurir?
          </h2>
          <button type="button" onClick={() => dialog.current?.close()} disabled={pending} aria-label="Tutup" className="text-muted hover:text-forest-950">
            <X size={18} />
          </button>
        </div>

        <p id={`${id}-ket`} className="text-sm text-muted">
          Pemesanan {namaLayanan} untuk pesanan ini akan dibatalkan dan tidak bisa diurungkan. Setelahnya Anda bisa memanggil kurir lagi.
        </p>

        {(error || !masihBisaDibatalkan) && (
          <p role="alert" className="rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
            {error ?? "Kurir sudah mengambil pesanan, pengiriman tidak bisa dibatalkan lagi."}
          </p>
        )}

        {masihBisaDibatalkan && (
        <div>
          <label htmlFor={`${id}-alasan`} className="mb-2 block text-sm font-semibold text-forest-950">
            Alasan pembatalan <span className="font-normal text-muted">(opsional)</span>
          </label>
          <textarea
            ref={isian}
            id={`${id}-alasan`}
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            maxLength={MAKS_ALASAN_BATAL}
            rows={3}
            placeholder="Mis. pembeli mengambil sendiri ke lapak"
            aria-describedby={`${id}-sisa`}
            className="w-full resize-none rounded-lg border border-line bg-white px-3.5 py-3 text-sm outline-none placeholder:text-muted/70 focus:border-forest-700 focus:ring-2 focus:ring-forest-100"
          />
          <p id={`${id}-sisa`} className="mt-1 text-right text-[11px] text-muted">
            {alasan.length}/{MAKS_ALASAN_BATAL} karakter
          </p>
        </div>
        )}

        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={btn.outline} onClick={() => dialog.current?.close()} disabled={pending}>
            {masihBisaDibatalkan ? "Kembali" : "Tutup"}
          </button>
          {masihBisaDibatalkan && (
            <button type="submit" className={tombolBahaya} disabled={pending}>
              {pending ? "Membatalkan…" : "Ya, batalkan kurir"}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
