"use client";

import { useState } from "react";
import type { Faq } from "@/types";

export function useFaq(items: Faq[]) {
  const [open, setOpen] = useState<number | null>(0);
  const [query, setQuery] = useState("");

  const list = items.map((f, index) => ({ ...f, index })).filter((f) => (f.tanya + f.kategori + f.jawab).toLowerCase().includes(query.toLowerCase()));
  const toggle = (index: number) => setOpen((cur) => (cur === index ? null : index));

  return { list, open, toggle, query, setQuery };
}
