import { todayInJakarta } from "./tanggal";

const HARI_MS = 24 * 60 * 60 * 1000;

/** Label kelompok beserta umur terbesarnya dalam hari; yang lebih lama masuk Older. */
const KELOMPOK = [
  ["Today", 0],
  ["Yesterday", 1],
  ["Previous 7 days", 7],
  ["Previous 30 days", 30],
] as const;

/** Nomor urut hari kalender di WIB. */
const nomorHari = (waktu: Date) => Date.parse(todayInJakarta(waktu)) / HARI_MS;

/** Mengelompokkan percakapan menurut hari terakhir dipakai. `daftar` sudah urut dari yang terbaru. */
export function kelompokWaktu<T extends { updatedAt: Date }>(daftar: T[], sekarang: Date): [label: string, isi: T[]][] {
  const hariIni = nomorHari(sekarang);
  const label = ({ updatedAt }: T) =>
    KELOMPOK.find(([, umurMaks]) => hariIni - nomorHari(updatedAt) <= umurMaks)?.[0] ?? "Older";
  return [...Map.groupBy(daftar, label)];
}
