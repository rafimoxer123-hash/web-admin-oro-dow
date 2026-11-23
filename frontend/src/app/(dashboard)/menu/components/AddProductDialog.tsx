"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { btn } from "@/components/ui";
import type { ProdukBaru } from "@/services/productClient";
import type { KategoriProduk } from "@/types";
import { ProductFormDialog } from "./ProductFormDialog";

interface Props {
  kategori: readonly KategoriProduk[];
  onSubmit: (data: ProdukBaru) => Promise<string | null>;
}

/** Tombol "Tambah produk" beserta dialognya. */
export function AddProductDialog({ kategori, onSubmit }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className={btn.primary} onClick={() => setOpen(true)}>
        <Plus size={14} /> Tambah produk
      </button>
      <ProductFormDialog kategori={kategori} open={open} onClose={() => setOpen(false)} onSubmit={onSubmit} />
    </>
  );
}
