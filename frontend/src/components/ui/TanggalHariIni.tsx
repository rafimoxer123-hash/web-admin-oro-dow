"use client";

import { useSyncExternalStore } from "react";

/** Tanggal hari ini; diisi setelah mount agar tidak berbeda antara server dan browser. */
const subscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;
const formatTanggal = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export function TanggalHariIni() {
  const siap = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const teks = siap ? formatTanggal.format(new Date()) : "";
  return <span suppressHydrationWarning>{teks || " "}</span>;
}
