"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { courierClient, type HasilKurir } from "@/services/courierClient";
import type { DaftarTarifKurir, InfoKurir, PengirimanDto, TarifKurir } from "@/types";

/** Jeda pemantauan status selama kurir masih aktif. */
export const JEDA_PANTAU_KURIR_MS = 10_000;

/** Galat yang berarti keadaan pesanan/kurir di server berbeda dari tampilan: muat ulang info. */
const PERLU_SEGARKAN = new Set([400, 404, 409]);

const kunciStatus = (info: InfoKurir) => (info.pengiriman ? `${info.pengiriman.id}:${info.pengiriman.status}` : null);

/**
 * Info kurir satu pesanan: memuat sekali saat dibuka, lalu memantau tiap 10 detik selama pengiriman aktif
 * (berhenti saat tidak aktif/ditinggalkan, jeda saat tab tersembunyi). Aksi memanggil/membatalkan
 * mengembalikan pesan galat (null bila berhasil), seperti onSubmit di formulir produk.
 */
export function useKurir(kode: string) {
  const [info, setInfo] = useState<InfoKurir | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [menyegarkan, setMenyegarkan] = useState(false);
  /** Teks untuk wilayah aria-live: hanya berubah bila status kurir berubah setelah pemuatan pertama. */
  const [pengumuman, setPengumuman] = useState("");
  // Nomor permintaan terakhir: hasil pemantauan yang lebih lama dari aksi/pemuatan terbaru diabaikan
  const urutan = useRef(0);
  const statusTerakhir = useRef<string | null | undefined>(undefined);

  const terapkan = useCallback((data: InfoKurir) => {
    const kunci = kunciStatus(data);
    if (statusTerakhir.current !== undefined && kunci !== statusTerakhir.current && data.pengiriman) {
      setPengumuman(`Status kurir: ${data.pengiriman.statusLabel}.`);
    }
    statusTerakhir.current = kunci;
    setInfo(data);
    setGalat(null);
  }, []);

  /** Menerapkan hasil GET info, kecuali sudah ada permintaan/aksi yang lebih baru. */
  const terima = useCallback(
    (nomor: number, res: HasilKurir<InfoKurir>) => {
      if (nomor !== urutan.current) return;
      if (res.ok) terapkan(res.data);
      else setGalat(res.message);
    },
    [terapkan],
  );

  const segarkan = useCallback(async () => {
    const nomor = ++urutan.current;
    terima(nomor, await courierClient.getInfo(kode));
  }, [kode, terima]);

  // Pemuatan pertama
  useEffect(() => {
    const nomor = ++urutan.current;
    void courierClient.getInfo(kode).then((res) => terima(nomor, res));
  }, [kode, terima]);

  const aktif = info?.pengiriman?.aktif ?? false;

  useEffect(() => {
    if (!aktif) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let berjalan = false;
    let berhenti = false;

    function jadwalkan() {
      clearTimeout(timer);
      if (!berhenti && !document.hidden) timer = setTimeout(pantau, JEDA_PANTAU_KURIR_MS);
    }
    async function pantau() {
      if (berjalan || berhenti || document.hidden) return;
      berjalan = true;
      await segarkan();
      berjalan = false;
      jadwalkan();
    }
    // Tab disembunyikan: jeda. Terlihat lagi: langsung perbarui lalu lanjut memantau.
    function saatVisibilitas() {
      if (document.hidden) clearTimeout(timer);
      else void pantau();
    }

    jadwalkan();
    document.addEventListener("visibilitychange", saatVisibilitas);
    return () => {
      berhenti = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", saatVisibilitas);
    };
  }, [aktif, segarkan]);

  /** Coba lagi setelah pemuatan pertama gagal (kembali ke keadaan memuat). */
  const muatUlang = () => {
    setGalat(null);
    void segarkan();
  };

  /** Tombol "Perbarui": muat ulang info tanpa menyembunyikan tampilan. */
  const perbarui = async () => {
    setMenyegarkan(true);
    await segarkan();
    setMenyegarkan(false);
  };

  /** Pengiriman baru/berubah dari aksi pedagang: tampilkan dulu, lalu ambil info lengkap (bisaPanggil, alasan). */
  const terapkanPengiriman = (pengiriman: PengirimanDto) => {
    if (info) terapkan({ ...info, pengiriman, bisaPanggil: false, alasan: null });
    void segarkan();
  };

  const ambilTarif = async (): Promise<HasilKurir<DaftarTarifKurir>> => {
    const res = await courierClient.getTarif(kode);
    if (!res.ok && res.status && PERLU_SEGARKAN.has(res.status)) void segarkan();
    return res;
  };

  const panggil = async (tarif: TarifKurir): Promise<string | null> => {
    const res = await courierClient.panggil(kode, { kurir: tarif.kurir, layanan: tarif.layanan });
    if (!res.ok) {
      if (res.status && PERLU_SEGARKAN.has(res.status)) void segarkan();
      return res.message;
    }
    terapkanPengiriman(res.data);
    return null;
  };

  const batal = async (alasan: string): Promise<string | null> => {
    const res = await courierClient.batal(kode, alasan.trim() || undefined);
    if (!res.ok) {
      if (res.status && PERLU_SEGARKAN.has(res.status)) void segarkan();
      return res.message;
    }
    terapkanPengiriman(res.data);
    return null;
  };

  return {
    info,
    galat,
    memuat: info === null && galat === null,
    menyegarkan,
    pengumuman,
    muatUlang,
    perbarui,
    ambilTarif,
    panggil,
    batal,
  };
}
