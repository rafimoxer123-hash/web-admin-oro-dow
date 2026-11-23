import type { NotifSistem } from "@/types";

/** Pengumuman dari pengelola pasar. Belum ada tabelnya di backend, jadi masih contoh; notifikasi pesanan sudah berasal dari data nyata. */
export const pengumuman: NotifSistem[] = [
  {
    id: 3,
    jenis: "Sistem",
    judul: "Jadwal kebersihan area pasar, Jumat 9 Oktober",
    waktu: "Hari ini · 07.00 WIB",
    isi: "Kantor Pasar Oro-Oro Dowo mengadakan pembersihan bersama pukul 15.00–16.00 WIB. Mohon seluruh pedagang merapikan area warung dan mengamankan perlengkapan sebelum kegiatan dimulai.",
    sumber: "Dari Kantor Pasar Oro-Oro Dowo",
    dibaca: false,
  },
];
