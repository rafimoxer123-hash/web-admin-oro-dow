"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cx } from "@/lib/cn";

interface Props {
  total: number;
  perPage: number;
  page: number;
  onPageChange: (page: number) => void;
  onPerPageChange: (perPage: number) => void;
}

export function Pagination({ total, perPage, page, onPageChange, onPerPageChange }: Props) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  const currentPage = Math.min(page, pages);
  const from = total === 0 ? 0 : (currentPage - 1) * perPage + 1;
  const to = Math.min(total, currentPage * perPage);
  const numbers = pages <= 5
    ? Array.from({ length: pages }, (_, i) => i + 1)
    : currentPage <= 3
      ? [1, 2, 3, 4, pages]
      : currentPage >= pages - 2
        ? [1, pages - 3, pages - 2, pages - 1, pages]
        : [1, currentPage - 1, currentPage, currentPage + 1, pages];
  const nav = "grid size-8 place-items-center rounded-md text-sm text-muted transition hover:bg-line/60 disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
      <div className="flex flex-wrap items-center gap-4">
        <span>Menampilkan {from}–{to} dari {total} data</span>
        <label className="flex items-center gap-2">
          Per halaman
          <select
            value={perPage}
            onChange={(event) => onPerPageChange(Number(event.target.value))}
            className="rounded-md border border-line bg-white px-2 py-1 text-xs text-forest-950"
            aria-label="Jumlah data per halaman"
          >
            {[8, 16, 32].map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-1">
        <button className={nav} disabled={currentPage === 1} onClick={() => onPageChange(currentPage - 1)} aria-label="Sebelumnya">
          <ChevronLeft size={16} />
        </button>
        {numbers.map((n, i) => (
          <span key={n}>
            {i > 0 && n - numbers[i - 1] > 1 && <span className="px-1 text-muted" aria-hidden="true">…</span>}
            <button
              onClick={() => onPageChange(n)}
              aria-current={n === currentPage ? "page" : undefined}
              className={cx(nav, n === currentPage && "bg-forest-900 font-semibold text-white hover:bg-forest-900")}
            >
              {n}
            </button>
          </span>
        ))}
        <button className={nav} disabled={currentPage === pages} onClick={() => onPageChange(currentPage + 1)} aria-label="Berikutnya">
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
