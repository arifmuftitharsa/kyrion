"use server";

import { randomUUID } from "node:crypto";
import { tanyaAsisten } from "@/lib/asisten/klien";
import { gagalTanya, jalankanTanya, type HasilTanyaUi } from "@/lib/asisten/tanya";
import { cariPercakapanMilik, riwayatTerakhir, simpanGiliran } from "@/lib/data/percakapan";
import { catatPercobaan } from "@/lib/data/percobaan-tanya";
import { catatKejadian } from "@/lib/log/keamanan";
import { wajibMasuk } from "@/lib/sesi";
import { skemaTanya } from "@/lib/skema";

// Endpoint publik: masukan tidak dipercaya, userId hanya dari sesi.
export async function tanya(masukan: unknown): Promise<HasilTanyaUi> {
  const { userId } = await wajibMasuk();
  const data = skemaTanya.safeParse(masukan);
  if (!data.success) return gagalTanya("masukan_tidak_valid");

  // wajibMasuk() di luar try: redirect() dan notFound() bekerja dengan melempar.
  try {
    return await jalankanTanya(userId, data.data, {
      cariPercakapanMilik,
      catatPercobaan,
      riwayatTerakhir,
      tanyaAsisten,
      simpanGiliran,
      catatKejadian,
      randomUUID,
      jam: () => new Date(),
    });
  } catch {
    // Galat asli tidak dicatat: pesan atau tumpukannya bisa memuat isi percakapan atau DSN.
    catatKejadian("asisten_gagal", { kode: "galat_internal" });
    return gagalTanya("asisten_tidak_tersedia");
  }
}
