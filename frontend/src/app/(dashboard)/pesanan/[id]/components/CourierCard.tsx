"use client";

import { useState } from "react";
import { Motorbike, RefreshCw } from "lucide-react";
import { Badge, btn, Card } from "@/components/ui";
import { useKurir } from "@/hooks/useKurir";
import type { LapakPenjemputan, ModeKurir, Pesanan } from "@/types";
import { CancelCourierDialog } from "./CancelCourierDialog";
import { CourierCallFlow } from "./CourierCallFlow";
import { CourierShipment } from "./CourierShipment";

interface Props {
  order: Pesanan;
  /** Lapak tempat kurir menjemput; null bila profil toko gagal dimuat */
  lapak: LapakPenjemputan | null;
}

const KETERANGAN_SIMULASI = "Tidak ada kurir sungguhan yang dipesan dan saldo tidak dipotong. Status kurir berjalan otomatis untuk uji coba.";

/**
 * Kartu "Pengantaran kurir" di detail pesanan: memanggil GoSend / GrabExpress (lewat Biteship) bila lapak
 * tidak bisa mengantar sendiri, lalu memantau kurirnya. Tidak tampil untuk pesanan yang diambil di lapak.
 */
export function CourierCard({ order, lapak }: Props) {
  if (!order.alamat) return null;
  // Pembeli baru saja membayar (halaman diperbarui otomatis): panel dipasang ulang agar info kurir (bisaPanggil) dimuat ulang
  return <PanelKurir key={order.bisaDiproses ? "bisa-diproses" : "menunggu-bayar"} order={order} lapak={lapak} />;
}

function PanelKurir({ order, lapak }: Props) {
  const kurir = useKurir(order.id);
  const { info } = kurir;
  const pengiriman = info?.pengiriman ?? null;
  // Fokus dipindah ke status kurir setiap kali pedagang berhasil memesan/membatalkan
  const [fokus, setFokus] = useState(0);
  const [bukaBatal, setBukaBatal] = useState(false);
  const bolehPanggilLagi = pengiriman !== null && pengiriman.tahap === "gagal" && !pengiriman.aktif;

  const alurPanggil = info && (
    <CourierCallFlow
      info={info}
      order={order}
      lapak={lapak}
      ulang={pengiriman !== null}
      ambilTarif={kurir.ambilTarif}
      panggil={kurir.panggil}
      onDipesan={() => setFokus((n) => n + 1)}
    />
  );

  const konfirmasiBatal = async (alasan: string) => {
    const pesan = await kurir.batal(alasan);
    if (!pesan) setFokus((n) => n + 1);
    return pesan;
  };

  return (
    <Card className="p-6">
      {/* Diumumkan pembaca layar setiap status kurir berubah (setelah pemuatan pertama) */}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {kurir.pengumuman}
      </p>

      <KepalaKartu mode={info?.mode} />

      {kurir.memuat && (
        <div role="status" className="mt-5 space-y-3">
          <span className="sr-only">Memuat info kurir…</span>
          <div className="h-4 w-2/3 animate-pulse rounded bg-line" />
          <div className="h-10 w-60 max-w-full animate-pulse rounded-lg bg-line/70" />
        </div>
      )}

      {!info && kurir.galat && (
        <div className="mt-5">
          <p role="alert" className="rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
            Info kurir belum bisa dimuat. {kurir.galat}
          </p>
          <button type="button" onClick={kurir.muatUlang} className={`${btn.outline} mt-3`}>
            <RefreshCw size={14} aria-hidden /> Coba lagi
          </button>
        </div>
      )}

      {info &&
        (pengiriman ? (
          <CourierShipment
            pengiriman={pengiriman}
            fokus={fokus}
            menyegarkan={kurir.menyegarkan}
            galatPantau={kurir.galat}
            onPerbarui={() => void kurir.perbarui()}
            onBatal={() => setBukaBatal(true)}
            aksiGagal={bolehPanggilLagi ? alurPanggil : undefined}
          />
        ) : (
          alurPanggil
        ))}

      {bukaBatal && pengiriman && (
        <CancelCourierDialog
          namaLayanan={pengiriman.namaLayanan}
          masihBisaDibatalkan={pengiriman.bisaDibatalkan}
          onClose={() => setBukaBatal(false)}
          onConfirm={konfirmasiBatal}
        />
      )}
    </Card>
  );
}

function KepalaKartu({ mode }: { mode?: ModeKurir }) {
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-forest-50 text-forest-800">
            <Motorbike size={20} aria-hidden />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-forest-950">Pengantaran kurir</h2>
            <p className="mt-0.5 text-xs text-muted">GoSend atau GrabExpress, dijemput langsung di lapak</p>
          </div>
        </div>
        {mode === "simulasi" && (
          <span title={KETERANGAN_SIMULASI}>
            <Badge tone="gold">Mode simulasi</Badge>
          </span>
        )}
      </div>

      {mode === "simulasi" && <p className="mt-4 rounded-lg bg-gold-50 px-4 py-2.5 text-xs leading-relaxed text-forest-950">{KETERANGAN_SIMULASI}</p>}
      {mode === "nonaktif" && (
        <p className="mt-4 rounded-lg bg-page px-4 py-2.5 text-xs leading-relaxed text-muted">Fitur kurir belum diaktifkan di server. Hubungi pengelola pasar bila lapak perlu memanggil kurir.</p>
      )}
    </>
  );
}
