import { unstable_rethrow } from "next/navigation";
import type { StatusForm } from "@/lib/status-form";

const PESAN_TANPA_JAWABAN = "Server tidak menjawab. Periksa koneksi Anda, lalu coba lagi.";

/**
 * Menjalankan Server Action dari peramban. Koneksi yang putus menjadi pesan di tempat, bukan halaman gangguan yang
 * menggantikan formulir beserta isinya.
 */
export async function jalankanAksi<S extends StatusForm>(aksi: () => Promise<S>): Promise<S> {
  try {
    return await aksi();
  } catch (galat) {
    unstable_rethrow(galat); // redirect dan 404 dari server harus tetap jalan
    return { pesan: PESAN_TANPA_JAWABAN } as S; // semua kolom status boleh kosong
  }
}
