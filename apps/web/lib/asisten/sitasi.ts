import { z } from "zod";
import type { SitasiUi } from "./tanya";

// z.object membuang kunci lain: kutipan, chunk_id, dan halaman tidak pernah lewat.
const skemaSitasiUi = z.object({ regulasi: z.string(), versi: z.string(), heading: z.string().nullable() });

/** Kolom messages.citations (JSON bebas) menjadi sitasi untuk UI; elemen yang tidak dikenali dibuang. */
export function sitasiTersimpan(nilai: unknown): SitasiUi[] {
  if (!Array.isArray(nilai)) return [];
  return nilai.flatMap((elemen) => {
    const hasil = skemaSitasiUi.safeParse(elemen);
    return hasil.success ? [hasil.data] : [];
  });
}
