import { kunciTanggal } from "@/lib/date";
import type { ItemPesanan, Pesanan, PesananDto } from "@/types";

const zona = "Asia/Jakarta";
const jam = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: zona });
const tanggal = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: zona });

const baris = (i: ItemPesanan) => `${i.qty}× ${i.nama}`;
const singkat = (i: ItemPesanan) => `${i.qty} ${i.nama.split(" ")[0]}`;

/** Mengubah data dari backend ke bentuk yang dipakai tampilan. */
export function toPesanan(dto: PesananDto): Pesanan {
  const waktu = new Date(dto.dibuatPada);
  return {
    id: `#${dto.kode}`,
    pembeli: dto.pembeli,
    items: dto.items.slice(0, 2).map(baris).join(", "),
    itemsDetail: dto.items.slice(2).map(baris).join(", "),
    ringkas: dto.items.map(singkat).join(" · "),
    total: dto.total,
    waktu: `${jam.format(waktu)} WIB`,
    tanggal: tanggal.format(waktu),
    tanggalKunci: kunciTanggal(waktu),
    metode: dto.metode,
    lunas: dto.lunas,
    status: dto.status,
    rincian: dto.items,
    alamat: dto.alamat ?? null,
    alamatLat: dto.alamatLat ?? null,
    alamatLng: dto.alamatLng ?? null,
    catatan: dto.catatan ?? null,
  };
}
