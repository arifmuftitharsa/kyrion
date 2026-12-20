// Pemetaan tombol tanya balik (docs/arsitektur.md bagian 3 butir 7). Murni; dipakai di klien.
import type { MasukanTanya } from "@/lib/skema";
import type { ResponsTanya } from "./kontrak";

// Sama dengan batas pilihan_dipilih di kontrak; pilihan dari model sendiri tidak dibatasi.
const MAKS_PILIHAN = 100;

export interface TombolTanyaBalik {
  label: string;
  /** null = tidak memanggil server, cukup fokuskan kotak input. */
  masukan: MasukanTanya | null;
}

/**
 * `asal` = masukan yang menghasilkan tanya balik ini. Menyalinnya membawa pertanyaan asal,
 * percakapanId, dan tanggalDipilih giliran sebelumnya ke giliran berikut.
 */
export function petakanTombol(
  asal: MasukanTanya,
  respons: Pick<ResponsTanya, "pilihan" | "tanggal_pilihan" | "tanggal_acuan">,
  hariIni: string,
): TombolTanyaBalik[] {
  const { pertanyaan, percakapanId, tanggalDipilih } = asal;
  const dasar: MasukanTanya = { pertanyaan, percakapanId, tanggalDipilih };

  return respons.pilihan.map((label, i) => {
    // Tanggal ambigu: tiap pilihan punya tanggalnya.
    if (respons.tanggal_pilihan.length > 0) {
      return { label, masukan: { ...dasar, tanggalDipilih: respons.tanggal_pilihan[i] } };
    }
    // Tanya balik dari model: router sudah menetapkan tanggal acuan.
    if (respons.tanggal_acuan !== null) {
      return { label, masukan: { ...dasar, pilihanDipilih: Array.from(label).slice(0, MAKS_PILIHAN).join("") } };
    }
    // Tanggal kabur: pilihan pertama = hari ini, sisanya pengguna menulis ulang tanggalnya.
    return { label, masukan: i === 0 ? { ...dasar, tanggalDipilih: hariIni } : null };
  });
}
