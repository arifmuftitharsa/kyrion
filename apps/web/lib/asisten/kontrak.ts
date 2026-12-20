// Cermin services/ai/kyrion_asisten/kontrak.py dan docs/arsitektur.md bagian 2. Ubah bersamaan.
import { z } from "zod";

// Dipangkas, lalu panjang dihitung per code point seperti Pydantic (bukan unit UTF-16).
function teks(maks = Infinity) {
  return z
    .string()
    .trim()
    .refine((nilai) => {
      const panjang = [...nilai].length;
      return panjang >= 1 && panjang <= maks;
    }, "panjang teks di luar batas");
}

// z.guid, bukan z.uuid: Pydantic UUID tidak memeriksa bit versi RFC.
const uuid = z.guid();
const tanggal = z.iso.date();

const skemaPesanRiwayat = z.strictObject({
  peran: z.enum(["pengguna", "asisten"]),
  isi: teks(1000),
});

export const skemaPermintaanTanya = z.strictObject({
  permintaan_id: uuid,
  percakapan_id: uuid,
  tanggal_hari_ini: tanggal,
  pertanyaan: teks(1000),
  tanggal_dipilih: tanggal.nullish(),
  pilihan_dipilih: teks(100).nullish(),
  riwayat: z.array(skemaPesanRiwayat).max(6).default([]),
});

const nomorHalaman = z.int().min(1);
const hitungan = z.int().min(0);

const skemaSitasi = z
  .object({
    jenis: z.enum(["potongan", "versi"]),
    regulasi: z.string(),
    version_id: uuid,
    versi: z.string(),
    heading: z.string().nullable(),
    chunk_id: uuid.nullable(),
    page_start: nomorHalaman.nullable(),
    page_end: nomorHalaman.nullable(),
    kutipan: z.string().nullable(),
  })
  .refine(
    (s) => s.page_start === null || s.page_end === null || s.page_end >= s.page_start,
    "page_end lebih kecil dari page_start",
  );

// z.object membuang field asing.
export const skemaResponsTanya = z
  .object({
    status: z.enum(["JAWABAN", "TANYA_BALIK", "TOLAK"]),
    jawaban: z.string(),
    pilihan: z.array(teks()),
    tanggal_pilihan: z.array(tanggal),
    tanggal_acuan: tanggal.nullable(),
    sitasi: z.array(skemaSitasi),
    alasan: z
      .enum([
        "di_luar_cakupan",
        "tidak_ada_konteks",
        "versi_tidak_tersedia",
        "tidak_terverifikasi",
        "batas_langkah",
        "diblokir_model",
        "tanggal_tidak_sah",
      ])
      .nullable(),
    regulasi_belum_tersedia: z.array(z.string()),
    meta: z.object({ model: z.string(), panggilan_model: hitungan, durasi_ms: hitungan }),
  })
  .refine((r) => {
    switch (r.status) {
      case "JAWABAN":
        return r.sitasi.length > 0 && r.pilihan.length === 0 && r.alasan === null;
      case "TANYA_BALIK":
        return r.pilihan.length >= 2 && r.pilihan.length <= 4 && r.sitasi.length === 0 && r.alasan === null;
      case "TOLAK":
        return r.alasan !== null && r.sitasi.length === 0 && r.pilihan.length === 0;
    }
  }, "pilihan, sitasi, atau alasan tidak sesuai status")
  .refine(
    (r) =>
      r.tanggal_pilihan.length === 0 ||
      (r.status === "TANYA_BALIK" && r.tanggal_pilihan.length === r.pilihan.length),
    "tanggal_pilihan hanya untuk TANYA_BALIK dan harus sepanjang pilihan",
  );

export type PermintaanTanya = z.input<typeof skemaPermintaanTanya>;
export type ResponsTanya = z.output<typeof skemaResponsTanya>;
