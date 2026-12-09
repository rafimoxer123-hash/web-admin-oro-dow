import { kunciTanggal } from "@/lib/date";
import { alasanRefundDari } from "@/lib/pembayaran";
import { isCod, metodeBaku } from "@/lib/paymentMethods";
import type { ItemPesanan, PembayaranPesanan, Pesanan, PesananDto, StatusBayar, StatusPesanan } from "@/types";

const zona = "Asia/Jakarta";
const jam = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: zona });
const tanggal = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: zona });

const baris = (i: ItemPesanan) => `${i.qty}× ${i.nama}`;
const singkat = (i: ItemPesanan) => `${i.qty} ${i.nama.split(" ")[0]}`;

const STATUS_BAYAR: readonly StatusBayar[] = ["menunggu", "berhasil", "gagal", "kedaluwarsa"];
const angka = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** Data pembayaran dari backend; field yang belum dikirim backend versi lama diberi nilai aman. */
function toPembayaran(
  p: PesananDto["pembayaran"],
  cadangan: { lunas: boolean; jumlah: number; statusPesanan: StatusPesanan },
): PembayaranPesanan | null {
  if (!p) return null;
  const perluRefund = Boolean(p.perluRefund);
  return {
    status: p.status && STATUS_BAYAR.includes(p.status) ? p.status : cadangan.lunas ? "berhasil" : "menunggu",
    penyedia: p.penyedia === "midtrans" ? "midtrans" : "manual",
    jumlah: angka(p.jumlah) ? p.jumlah : cadangan.jumlah,
    dibayarPada: p.dibayarPada ?? null,
    kedaluwarsaPada: p.kedaluwarsaPada ?? null,
    jenisBayar: p.jenisBayar ?? null,
    referensi: p.referensi ?? null,
    perluRefund,
    // Backend lama belum mengirim alasanRefund: Dibatalkan = dana masuk setelah batal, selain itu pembayaran ganda
    alasanRefund: alasanRefundDari(perluRefund, p.alasanRefund, cadangan.statusPesanan),
  };
}

/** Mengubah data dari backend ke bentuk yang dipakai tampilan. */
export function toPesanan(dto: PesananDto): Pesanan {
  const waktu = new Date(dto.dibuatPada);
  const metode = metodeBaku(dto.metode);
  const ongkir = angka(dto.ongkir) ? dto.ongkir : 0;
  const totalBayar = angka(dto.totalBayar) ? dto.totalBayar : dto.total + ongkir;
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
    metode,
    lunas: dto.lunas,
    status: dto.status,
    ongkir,
    totalBayar,
    // Backend lama belum mengirim bisaDiproses: aturannya sama, yaitu COD atau sudah lunas
    bisaDiproses: typeof dto.bisaDiproses === "boolean" ? dto.bisaDiproses : isCod(metode) || dto.lunas,
    pembayaran: toPembayaran(dto.pembayaran, { lunas: dto.lunas, jumlah: totalBayar, statusPesanan: dto.status }),
    rincian: dto.items,
    alamat: dto.alamat ?? null,
    alamatLat: dto.alamatLat ?? null,
    alamatLng: dto.alamatLng ?? null,
    catatan: dto.catatan ?? null,
  };
}
