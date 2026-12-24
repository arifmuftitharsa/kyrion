import type { BarisRincian } from "@/components/Rincian";
import Tanggal from "@/components/Tanggal";
import type { AdminVersion } from "@/lib/data/versions";

/** Isi kartu di halaman yang mengubah atau menghapus satu versi. */
export const rincianVersi = (namaRegulasi: string, version: AdminVersion): BarisRincian[] => [
  ["Regulasi", namaRegulasi],
  ["Versi", version.versionNumber],
  ["Mulai berlaku", <Tanggal key="tanggal" iso={version.effectiveDate} />],
  ["Berkas", version.fileName ?? "Belum ada"],
];
