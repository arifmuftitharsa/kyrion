"use server";

import { revalidatePath } from "next/cache";
import { sitasiTersimpan } from "@/lib/asisten/sitasi";
import type { SitasiUi } from "@/lib/asisten/tanya";
import { bacaPercakapanAdmin, hapusPercakapanSisiAdmin } from "@/lib/data/percakapan";
import { catatGalat } from "@/lib/log/galat";
import { catatKejadian } from "@/lib/log/keamanan";
import { wajibAdmin } from "@/lib/sesi";
import { MAKS_ALASAN, skemaBacaPercakapan, skemaIdPercakapan } from "@/lib/skema";
import type { StatusForm } from "@/lib/status-form";

export interface PesanTersimpan {
  id: string;
  role: "PENGGUNA" | "ASISTEN";
  responseType: "JAWABAN" | "TANYA_BALIK" | "TOLAK" | null;
  content: string;
  sitasi: SitasiUi[];
}

export type HasilBacaPercakapan = { ok: true; daftar: PesanTersimpan[] } | { ok: false; galat: string };

const gagalBaca = (galat: string): HasilBacaPercakapan => ({ ok: false, galat });

// Endpoint publik: masukan tidak dipercaya, pelaku hanya dari sesi.
export async function bacaPercakapan(masukan: unknown): Promise<HasilBacaPercakapan> {
  const admin = await wajibAdmin();
  const data = skemaBacaPercakapan.safeParse(masukan);
  if (!data.success) return gagalBaca(`Alasan wajib diisi, maksimal ${MAKS_ALASAN} karakter.`);

  try {
    const pesan = await bacaPercakapanAdmin(admin.id, data.data.id, data.data.alasan);
    if (!pesan) return gagalBaca("Percakapan tidak ditemukan.");
    return {
      ok: true,
      daftar: pesan.map(({ citations, ...p }) => ({ ...p, sitasi: sitasiTersimpan(citations) })),
    };
  } catch (e) {
    catatGalat("bacaPercakapan gagal", e);
    catatKejadian("baca_percakapan_gagal", { userId: admin.id, kode: "galat_internal" });
    return gagalBaca("Percakapan tidak dapat dibuka. Coba lagi.");
  }
}

// id diikat lewat .bind dan bisa dimanipulasi klien.
export async function hapusPercakapanAdmin(id: string): Promise<StatusForm> {
  const admin = await wajibAdmin();
  if (!skemaIdPercakapan.safeParse(id).success || !(await hapusPercakapanSisiAdmin(admin.id, id))) {
    return { pesan: "Percakapan tidak dapat disembunyikan. Muat ulang halaman, lalu coba lagi." };
  }
  revalidatePath("/admin/percakapan");
  return {};
}
