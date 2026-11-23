"use client";

import { useSyncExternalStore } from "react";

/** false saat render di server & hydration awal, true setelah komponen aktif di browser. */
export function useHydrated() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
