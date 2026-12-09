"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePantauBerkala } from "@/hooks/usePantauBerkala";
import { JUMLAH_NOTIF_PESANAN, keNotifPesanan, tandaNotifPesanan } from "@/lib/mappers/notification";
import { toPesanan } from "@/lib/mappers/order";
import { PESAN_BELUM_DIBAYAR, PESAN_SUDAH_DIBAYAR, menungguPembayaran, sudahDibayarOnline } from "@/lib/pembayaran";
import { orderClient } from "@/services/orderClient";
import type { Notifikasi, NotifPesanan, StatusPesanan, TabNotifikasi } from "@/types";

/** Jeda minimum sebelum memuat ulang lagi untuk keadaan server yang sama (lihat pemeriksaan berkala di bawah). */
const JEDA_MUAT_ULANG_SAMA_MS = 60_000;

/** Kunci tanda dibaca per notifikasi (sama dengan key kartunya di NotificationsView). */
const kunci = (n: Notifikasi) => (n.jenis === "Sistem" ? `s-${n.id}` : n.kode);

/**
 * Status di data server yang masih mendahului status tujuan. Status pesanan hanya maju, jadi selama data server
 * masih menunjukkan salah satunya, perubahan yang dikirim dari halaman ini belum tercermin (permintaan masih berjalan,
 * atau data dimuat sebelum perubahan tersimpan) dan status tujuannya yang ditampilkan.
 */
const MENDAHULUI: Record<StatusPesanan, readonly StatusPesanan[]> = {
  Baru: [],
  Diproses: ["Baru"],
  Selesai: ["Baru", "Diproses"],
  Dibatalkan: ["Baru"],
};

/** Salinan peta dengan `kode` diisi `status`, atau dihapus bila `status` kosong. */
function denganStatus(peta: ReadonlyMap<string, StatusPesanan>, kode: string, status: StatusPesanan | undefined) {
  const baru = new Map(peta);
  if (status) baru.set(kode, status);
  else baru.delete(kode);
  return baru;
}

export function useNotifications(initial: Notifikasi[]) {
  const router = useRouter();
  const [tab, setTab] = useState<TabNotifikasi>("Semua");
  const [pendingKode, setPendingKode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Daftar selalu mengikuti data server (`initial`, diperbarui lewat router.refresh: setelah aksi, atau saat
  // pemeriksaan berkala di bawah menemukan perubahan).
  // Di atasnya diterapkan yang dilakukan di halaman ini agar tidak hilang saat data dimuat ulang: tanda dibaca dan
  // status yang dikirim ke server.
  const [dibacaLokal, setDibacaLokal] = useState<ReadonlySet<string>>(() => new Set());
  const [statusTerkirim, setStatusTerkirim] = useState<ReadonlyMap<string, StatusPesanan>>(() => new Map());

  const items = initial.map((n): Notifikasi => {
    const dibaca = n.dibaca || dibacaLokal.has(kunci(n));
    if (n.jenis === "Sistem") return dibaca === n.dibaca ? n : { ...n, dibaca };
    const terkirim = statusTerkirim.get(n.kode);
    const status = terkirim && MENDAHULUI[terkirim].includes(n.status) ? terkirim : n.status;
    return dibaca === n.dibaca && status === n.status ? n : { ...n, dibaca, status };
  });

  const unread = items.filter((n) => !n.dibaca).length;
  const list = items.filter((n) => tab === "Semua" || n.jenis === tab);
  const count = (jenis?: Notifikasi["jenis"]) => items.filter((n) => !jenis || n.jenis === jenis).length;
  const markAllRead = () => setDibacaLokal((s) => new Set([...s, ...initial.map(kunci)]));
  // Ada pesanan online yang belum dibayar: keadaan pesanan diperiksa berkala agar tombol "Menunggu pembayaran"
  // berganti menjadi Terima begitu pembeli membayar.
  const adaMenungguBayar = items.some((n) => n.jenis === "Pesanan Masuk" && menungguPembayaran(n));

  // Pemeriksaan berkala (15 detik, jeda saat tab tersembunyi) memakai satu permintaan ringan: pesanan terbaru yang
  // tampil di sini. Halaman baru dimuat ulang (router.refresh: layout dan halaman, beberapa permintaan ke backend) bila
  // keadaannya berbeda dari data server di halaman ini, mis. pesanan baru saja dibayar atau ada pesanan baru.
  // Pemeriksaan yang gagal (429 dari pembatas backend, server mati) tidak memuat ulang halaman, jadi halaman tidak
  // berganti menjadi halaman galat; jedanya diperpanjang sampai pemeriksaan berhasil lagi.
  const tandaServer = tandaNotifPesanan(initial);
  const [dimuatUlang, setDimuatUlang] = useState<{ tanda: string; pada: number } | null>(null);
  const pantauGagal = usePantauBerkala(adaMenungguBayar, async () => {
    const res = await orderClient.getTerbaru(JUMLAH_NOTIF_PESANAN);
    if (!res.ok) {
      // Sesi berakhir: muat ulang agar server mengarahkan ke halaman login
      if (res.status === 401) router.refresh();
      return false;
    }
    const tanda = tandaNotifPesanan(res.data.map((dto) => keNotifPesanan(toPesanan(dto))));
    // Sekali per keadaan baru; bila data halaman belum juga menyusul (mis. muat ulang sebelumnya terputus), diulang
    // paling cepat semenit kemudian, bukan tiap pemeriksaan
    const kini = Date.now();
    if (tanda !== tandaServer && (tanda !== dimuatUlang?.tanda || kini - dimuatUlang.pada >= JEDA_MUAT_ULANG_SAMA_MS)) {
      setDimuatUlang({ tanda, pada: kini });
      router.refresh();
    }
    return true;
  });

  /** Mengubah status pesanan di backend; tampilan diperbarui lebih dulu dan dikembalikan bila ditolak. */
  const ubah = async (notif: NotifPesanan, status: StatusPesanan) => {
    if (pendingKode) return;
    // Penjaga tampilan (backend tetap penentunya): pesanan online belum dibayar tidak bisa diproses,
    // yang sudah dibayar tidak bisa ditolak toko.
    if (status !== "Dibatalkan" && menungguPembayaran(notif)) {
      setError(PESAN_BELUM_DIBAYAR);
      return;
    }
    if (status === "Dibatalkan" && sudahDibayarOnline(notif)) {
      setError(PESAN_SUDAH_DIBAYAR);
      return;
    }
    const sebelumnya = statusTerkirim.get(notif.kode);
    setError(null);
    setPendingKode(notif.kode);
    setDibacaLokal((s) => new Set(s).add(kunci(notif)));
    setStatusTerkirim((peta) => denganStatus(peta, notif.kode, status));
    const res = await orderClient.updateStatus(notif.kode, status);
    setPendingKode(null);
    if (!res.ok) {
      setStatusTerkirim((peta) => denganStatus(peta, notif.kode, sebelumnya));
      setError(res.message ?? "Gagal mengubah status pesanan.");
      // Ditolak server (mis. 409: pesanan baru saja dibayar atau dibatalkan): kartu ini usang, ambil data terbaru.
      // Tidak untuk 429 (dibatasi pembatas backend) dan galat 5xx/jaringan: selama backend menolak atau tidak
      // terjangkau, memuat ulang hanya mengganti halaman dengan halaman galat.
      if (res.status !== undefined && res.status >= 400 && res.status < 500 && res.status !== 429) router.refresh();
    } else {
      router.refresh(); // data server terbaru; angka di menu Pesanan ikut diperbarui
    }
  };

  const terima = (n: NotifPesanan) => ubah(n, "Diproses");
  const tolak = (n: NotifPesanan) => ubah(n, "Dibatalkan");
  const selesaikan = (n: NotifPesanan) => ubah(n, "Selesai");

  return { list, tab, setTab, unread, count, markAllRead, terima, tolak, selesaikan, pendingKode, error, adaMenungguBayar, pantauGagal };
}
