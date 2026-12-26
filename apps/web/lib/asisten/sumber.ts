// Terpisah dari sitasi.ts supaya Zod tidak ikut ke bundel peramban.
import type { SitasiUi } from "./tanya";

export interface Sumber {
  regulasi: string;
  /** Versi dan bagian yang dirujuk. */
  keterangan: string;
}

/** Isi daftar "Sumber": tanpa duplikat, urut menurut kemunculan pertama. */
export function daftarSumber(sitasi: SitasiUi[]): Sumber[] {
  const semua = sitasi.map(({ regulasi, versi, heading }) => ({
    regulasi,
    keterangan: heading ? `Versi ${versi}, ${heading}` : `Versi ${versi}`,
  }));
  const sama = (a: Sumber, b: Sumber) => a.regulasi === b.regulasi && a.keterangan === b.keterangan;
  return semua.filter((sumber, i) => semua.findIndex((lain) => sama(lain, sumber)) === i);
}
