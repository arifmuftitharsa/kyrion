"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { tanyaAsisten } from "@/lib/asisten/klien";
import { gagalTanya, jalankanTanya, type HasilTanyaUi } from "@/lib/asisten/tanya";
import { cariPercakapanMilik, hapusPercakapanMilik, riwayatTerakhir, simpanGiliran } from "@/lib/data/percakapan";
import { catatPercobaan } from "@/lib/data/percobaan-tanya";
import { catatKejadian } from "@/lib/log/keamanan";
import { wajibMasuk } from "@/lib/sesi";
import { skemaIdPercakapan, skemaTanya } from "@/lib/skema";
import type { StatusForm } from "@/lib/status-form";

const PESAN_GAGAL_HAPUS = "Percakapan tidak dapat dihapus. Muat ulang halaman, lalu coba lagi.";

// Endpoint publik: masukan tidak dipercaya, userId dan peran hanya dari sesi.
export async function tanya(masukan: unknown): Promise<HasilTanyaUi> {
  const sesi = await wajibMasuk();
  const data = skemaTanya.safeParse(masukan);
  if (!data.success) return gagalTanya("masukan_tidak_valid");

  // wajibMasuk() di luar try: redirect() dan notFound() bekerja dengan melempar.
  try {
    const hasil = await jalankanTanya(sesi, data.data, {
      cariPercakapanMilik,
      catatPercobaan,
      riwayatTerakhir,
      tanyaAsisten,
      simpanGiliran,
      catatKejadian,
      randomUUID,
      jam: () => new Date(),
    });
    if (hasil.ok) refresh(); // riwayat di bilah sisi ikut berubah
    return hasil;
  } catch {
    // Galat asli tidak dicatat: pesan atau tumpukannya bisa memuat isi percakapan atau DSN.
    catatKejadian("asisten_gagal", { kode: "galat_internal" });
    return gagalTanya("asisten_tidak_tersedia");
  }
}

// id datang dari klien dan bisa dimanipulasi.
export async function hapusPercakapanSaya(id: string): Promise<StatusForm> {
  const { userId } = await wajibMasuk();
  // Satu pesan untuk bentuk salah, tidak ada, milik orang lain, dan sudah dihapus (F-22).
  if (!skemaIdPercakapan.safeParse(id).success || !(await hapusPercakapanMilik(userId, id))) {
    return { pesan: PESAN_GAGAL_HAPUS };
  }
  refresh();
  return {};
}
