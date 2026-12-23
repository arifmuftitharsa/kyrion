// Terpisah dari sitasi.ts supaya Zod tidak ikut ke bundel peramban.
import type { SitasiUi } from "./tanya";

/** Label daftar "Sumber": tanpa duplikat, urut menurut kemunculan pertama. */
export function daftarSumber(sitasi: SitasiUi[]): string[] {
  const label = sitasi.map(
    ({ regulasi, versi, heading }) => `${regulasi}, versi ${versi}${heading ? `, ${heading}` : ""}`,
  );
  return [...new Set(label)];
}
