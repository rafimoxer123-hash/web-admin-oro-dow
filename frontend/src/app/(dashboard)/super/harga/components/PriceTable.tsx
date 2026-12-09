"use client";

import { useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { SearchInput } from "@/components/form";
import { btn, Card } from "@/components/ui";
import { usePriceRanges } from "@/hooks/usePriceRanges";
import { rupiah } from "@/lib/format";
import { validateAcuan, type FieldErrors } from "@/lib/validators";
import type { HargaAcuanItem } from "@/types";

const input =
  "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-100";

export function PriceTable({ items }: { items: HargaAcuanItem[] }) {
  const { rows, query, setQuery, tambah, ubah, hapus, error, total } =
    usePriceRanges(items);
  /** id baris yang sedang diedit; null = form tambah baru */
  const [edit, setEdit] = useState<HargaAcuanItem | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [galat, setGalat] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [versi, setVersi] = useState(0); // mengosongkan form setelah berhasil

  // State pagination
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const totalPages = Math.max(1, Math.ceil(rows.length / perPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * perPage;
  const paginatedRows = rows.slice(startIdx, startIdx + perPage);

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1)
    .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
    .reduce<(number | "...")[]>((acc, p, idx, arr) => {
      if (idx > 0 && p - arr[idx - 1] > 1) {
        acc.push("...");
      }
      acc.push(p);
      return acc;
    }, []);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const data = {
      kataKunci: String(d.get("kataKunci") ?? "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " "),
      min: Number(d.get("min")),
      maks: Number(d.get("maks")),
    };
    const salah = validateAcuan(data);
    setErrors(salah);
    setGalat(null);
    if (Object.keys(salah).length > 0) return;

    setPending(true);
    const pesan = edit ? await ubah(edit.id, data) : await tambah(data);
    setPending(false);
    if (pesan) return setGalat(pesan);
    setEdit(null);
    setVersi((v) => v + 1);
  };

  const mulaiEdit = (h: HargaAcuanItem) => {
    setEdit(h);
    setErrors({});
    setGalat(null);
    setVersi((v) => v + 1);
  };

  return (
    <>
      <Card className="p-6">
        <h2 className="text-lg font-semibold text-forest-950">
          {edit ? `Ubah acuan “${edit.kataKunci}”` : "Tambah harga acuan"}
        </h2>
        <p className="mt-1 text-xs text-muted">
          Kata kunci dicocokkan dengan nama produk. Kata kunci yang lebih
          panjang menang, mis. “es teh” mengalahkan “es”.
        </p>
        <form
          key={versi}
          onSubmit={submit}
          noValidate
          className="mt-4 grid items-start gap-4 sm:grid-cols-[1fr_160px_160px_auto]"
        >
          <div>
            <input
              name="kataKunci"
              placeholder="mis. es jeruk"
              defaultValue={edit?.kataKunci}
              aria-label="Kata kunci"
              aria-invalid={errors.kataKunci ? true : undefined}
              className={input}
            />
            {errors.kataKunci && (
              <p className="mt-1.5 text-xs text-danger">{errors.kataKunci}</p>
            )}
          </div>
          <div>
            <input
              name="min"
              type="number"
              inputMode="numeric"
              placeholder="Harga min"
              defaultValue={edit?.min}
              aria-label="Harga minimum"
              aria-invalid={errors.min ? true : undefined}
              className={input}
            />
            {errors.min && (
              <p className="mt-1.5 text-xs text-danger">{errors.min}</p>
            )}
          </div>
          <div>
            <input
              name="maks"
              type="number"
              inputMode="numeric"
              placeholder="Harga maks"
              defaultValue={edit?.maks}
              aria-label="Harga maksimum"
              aria-invalid={errors.maks ? true : undefined}
              className={input}
            />
            {errors.maks && (
              <p className="mt-1.5 text-xs text-danger">{errors.maks}</p>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={pending}
              className={`${btn.primary} h-10`}
            >
              {edit ? (
                "Simpan"
              ) : (
                <>
                  <Plus size={14} /> Tambah
                </>
              )}
            </button>
            {edit && (
              <button
                type="button"
                className={`${btn.outline} h-10`}
                onClick={() => {
                  setEdit(null);
                  setVersi((v) => v + 1);
                }}
              >
                Batal
              </button>
            )}
          </div>
        </form>
        {galat && (
          <p
            role="alert"
            className="mt-3 rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger"
          >
            {galat}
          </p>
        )}
      </Card>

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 className="text-lg font-semibold text-forest-950">
            Daftar acuan ({total})
          </h2>
          <SearchInput
            value={query}
            onChange={(val) => {
              setQuery(val);
              setPage(1);
            }}
            placeholder="Cari kata kunci..."
            className="w-60"
          />
        </div>
        {error && (
          <p
            role="alert"
            className="mx-5 mb-4 rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger"
          >
            {error}
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-140 text-left text-sm">
            <thead className="bg-page text-xs text-muted">
              <tr>
                <th className="px-5 py-3 font-medium">Kata kunci</th>
                <th className="px-5 py-3 font-medium">Harga minimum</th>
                <th className="px-5 py-3 font-medium">Harga maksimum</th>
                <th className="px-5 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {paginatedRows.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-12 text-center text-muted">
                    Tidak ada acuan yang cocok.
                  </td>
                </tr>
              )}
              {paginatedRows.map((h) => (
                <tr key={h.id} className="border-t border-line">
                  <td className="px-5 py-3.5 font-semibold">{h.kataKunci}</td>
                  <td className="px-5 py-3.5">{rupiah(h.min)}</td>
                  <td className="px-5 py-3.5">{rupiah(h.maks)}</td>
                  <td className="px-5 py-3.5">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className={`${btn.outline} h-9 px-3 text-xs`}
                        onClick={() => mulaiEdit(h)}
                        aria-label={`Ubah ${h.kataKunci}`}
                      >
                        <Pencil size={13} /> Ubah
                      </button>
                      <button
                        type="button"
                        className={`${btn.outline} h-9 px-3 text-xs text-danger`}
                        onClick={() =>
                          window.confirm(
                            `Hapus acuan “${h.kataKunci}”? Produk dengan nama itu akan memakai rentang per kategori.`
                          ) && hapus(h.id)
                        }
                        aria-label={`Hapus ${h.kataKunci}`}
                      >
                        <Trash2 size={13} /> Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {rows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-page/50 px-5 py-3.5 text-xs">
            <div className="flex items-center gap-3 text-muted">
              <span>
                Menampilkan{" "}
                <strong className="font-semibold text-forest-950">
                  {startIdx + 1}
                </strong>
                –
                <strong className="font-semibold text-forest-950">
                  {Math.min(startIdx + perPage, rows.length)}
                </strong>{" "}
                dari{" "}
                <strong className="font-semibold text-forest-950">
                  {rows.length}
                </strong>{" "}
                acuan
              </span>
              <select
                value={perPage}
                onChange={(e) => {
                  setPerPage(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Jumlah baris per halaman"
                className="h-8 rounded-lg border border-line bg-white px-2 text-xs text-forest-950 outline-none focus:border-forest-700"
              >
                <option value={10}>10 / hal</option>
                <option value={20}>20 / hal</option>
                <option value={50}>50 / hal</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className={`${btn.outline} h-8 px-2.5 text-xs disabled:pointer-events-none disabled:opacity-40`}
              >
                <ChevronLeft size={14} /> Sebelumnya
              </button>

              {pageNumbers.map((p, idx) =>
                p === "..." ? (
                  <span
                    key={`dots-${idx}`}
                    className="px-1.5 text-xs text-muted"
                  >
                    ...
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p)}
                    className={`h-8 min-w-8 rounded-lg px-2.5 text-xs font-semibold transition ${safePage === p
                        ? "bg-forest-950 text-white"
                        : `${btn.outline} h-8`
                      }`}
                  >
                    {p}
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className={`${btn.outline} h-8 px-2.5 text-xs disabled:pointer-events-none disabled:opacity-40`}
              >
                Berikutnya <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </Card>
    </>
  );
}