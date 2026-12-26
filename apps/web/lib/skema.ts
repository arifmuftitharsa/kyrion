import { z } from "zod";
import { skemaPermintaanTanya } from "@/lib/asisten/kontrak";
import { susunTanggalIso } from "@/lib/domain/tanggal";

// Dipakai untuk tambah dan ubah regulasi (field yang bisa diisi sama).
// Keberadaan kategori dicek terpisah di Server Action (butuh data tersimpan).
export const skemaRegulasi = z.object({
  name: z
    .string({ error: "Nama regulasi wajib diisi" })
    .trim()
    .min(5, "Nama regulasi minimal 5 karakter")
    .max(120, "Nama regulasi maksimal 120 karakter"),
  categoryId: z.uuid({ error: "Pilih salah satu kategori" }),
  // Opsional: textarea kosong dikirim sebagai "" lalu disimpan null.
  description: z
    .string()
    .trim()
    .max(300, "Deskripsi maksimal 300 karakter")
    .optional()
    .transform((nilai) => (nilai ? nilai : null)),
});

export type MasukanRegulasi = z.infer<typeof skemaRegulasi>;

// ID dari argumen terikat (.bind) bisa dimanipulasi klien, jadi tetap divalidasi.
export const skemaIdRegulasi = z.uuid({ error: "ID regulasi tidak valid" });

// Dipakai untuk tambah dan ganti nama kategori (F-10).
export const skemaKategori = z.object({
  name: z
    .string({ error: "Nama kategori wajib diisi" })
    .trim()
    .min(3, "Nama kategori minimal 3 karakter")
    .max(50, "Nama kategori maksimal 50 karakter"),
});

export const skemaIdKategori = z.uuid({ error: "ID kategori tidak valid" });

// Body POST API: field tak dikenal ditolak (N-04).
export const skemaKategoriBaru = z.strictObject({ name: skemaKategori.shape.name });

// Ubah sebagian kategori: semua field opsional, tetapi minimal satu harus dikirim.
// strictObject menolak field asing seperti slug.
export const skemaKategoriUbah = z
  .strictObject({ name: skemaKategori.shape.name.optional() })
  .refine((o) => o.name !== undefined, { error: "Kirim minimal satu field untuk diubah" });

const PESAN_HARI = "Tanggal harus angka 1 sampai 31";
const PESAN_BULAN = "Pilih bulan";
const PESAN_TAHUN = "Tahun harus antara 2000 dan 2100";
const PESAN_TANGGAL = "Tanggal mulai berlaku tidak ada di kalender";

/** Angka bulat dari FormData dalam rentang [min, max]; "" dan teks non-angka ditolak. */
const angkaDalamRentang = (min: number, max: number, pesan: string) =>
  z.coerce.number({ error: pesan }).int(pesan).min(min, pesan).max(max, pesan);

// Dipakai untuk tambah dan ubah versi. Status sengaja tidak ada: server selalu
// menulis DRAF saat tambah dan tidak pernah mengubah status saat ubah.
// Tanggal datang sebagai tiga kolom (hari, bulan, tahun) agar tidak ambigu
// terhadap urutan bahasa browser, lalu disusun menjadi effectiveDate ISO.
export const skemaVersi = z
  .object({
    versionNumber: z
      .string({ error: "Nomor versi wajib diisi" })
      .trim()
      .min(1, "Nomor versi wajib diisi")
      .max(30, "Nomor versi maksimal 30 karakter"),
    effectiveDay: angkaDalamRentang(1, 31, PESAN_HARI),
    effectiveMonth: angkaDalamRentang(1, 12, PESAN_BULAN),
    effectiveYear: angkaDalamRentang(2000, 2100, PESAN_TAHUN),
    changeSummary: z
      .string()
      .trim()
      .max(500, "Ringkasan perubahan maksimal 500 karakter")
      .optional()
      .transform((nilai) => (nilai ? nilai : null)),
  })
  .transform(({ effectiveDay, effectiveMonth, effectiveYear, ...sisa }, ctx) => {
    const effectiveDate = susunTanggalIso(effectiveDay, effectiveMonth, effectiveYear);
    // z.iso.date() menolak tanggal mustahil seperti 31 Juni atau 29 Februari 2027.
    if (!z.iso.date().safeParse(effectiveDate).success) {
      ctx.issues.push({ code: "custom", message: PESAN_TANGGAL, input: effectiveDate, path: ["effectiveDate"] });
      return z.NEVER;
    }
    return { ...sisa, effectiveDate };
  });

export type MasukanVersi = z.infer<typeof skemaVersi>;

export const skemaIdVersi = z.uuid({ error: "ID versi tidak valid" });

export const skemaIdSesi = z.uuid({ error: "ID sesi tidak valid" });

export const skemaIdPercakapan = z.uuid({ error: "ID percakapan tidak valid" });

// Alasan Admin membuka percakapan (F-47), disimpan di audit_logs.keterangan.
export const MAKS_ALASAN = 300;
export const skemaBacaPercakapan = z.strictObject({
  id: skemaIdPercakapan,
  alasan: z.string().trim().min(1).max(MAKS_ALASAN),
});

const PESAN_HALAMAN = "Halaman harus bilangan bulat 1 sampai 10000";

// Dipakai untuk tambah dan ubah Change (F-04). Versi induk tidak ada di sini:
// ID-nya datang dari argumen terikat dan dicek terhadap data tersimpan.
export const skemaPerubahan = z.object({
  description: z
    .string({ error: "Deskripsi perubahan wajib diisi" })
    .trim()
    .min(1, "Deskripsi perubahan wajib diisi")
    .max(500, "Deskripsi perubahan maksimal 500 karakter"),
  source: z.enum(["CHANGELOG", "PERBANDINGAN"], { error: "Pilih sumber perubahan" }),
  // Opsional: input kosong dikirim sebagai "" lalu disimpan null.
  page: z
    .string()
    .trim()
    .optional()
    .transform((nilai, ctx) => {
      if (!nilai) return null;
      const halaman = /^\d{1,5}$/.test(nilai) ? Number(nilai) : 0;
      if (halaman < 1 || halaman > 10000) {
        ctx.issues.push({ code: "custom", message: PESAN_HALAMAN, input: nilai });
        return z.NEVER;
      }
      return halaman;
    }),
});

export type MasukanPerubahan = z.infer<typeof skemaPerubahan>;

export const skemaIdPerubahan = z.uuid({ error: "ID perubahan tidak valid" });

const PESAN_PILIH_VERSI = "Pilih versi lama dan versi baru.";
const pilihanVersi = z
  .string({ error: PESAN_PILIH_VERSI })
  .min(1, PESAN_PILIH_VERSI)
  .pipe(z.uuid("Pilihan versi tidak valid."));

// Query string perbandingan versi (F-04): dari = versi lama, ke = versi baru.
export const skemaBanding = z.object({ dari: pilihanVersi, ke: pilihanVersi });

const POLA_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Parameter URL unduhan berkas (Route Handler): tidak valid diperlakukan sebagai 404.
export const skemaParamBerkas = z.object({
  slug: z.string().regex(POLA_SLUG),
  versionId: skemaIdVersi,
});

// Query GET /api/v1/regulations (F-01). strictObject menolak parameter tak dikenal;
// parameter ganda tiba sebagai array sehingga ditolak oleh z.string.
export const skemaQueryRegulasi = z.strictObject({
  category: z
    .string({ error: "Kategori harus berupa satu nilai" })
    .regex(POLA_SLUG, "Format slug kategori tidak valid")
    .optional(),
});

const PESAN_PAGE = "page harus bilangan bulat 1 sampai 10000";
const PESAN_LIMIT = "limit harus bilangan bulat 1 sampai 50";

// Query GET /api/v1/categories. Batas atas page mencegah skip raksasa sampai ke database.
export const skemaKueriKategori = z.strictObject({
  page: angkaDalamRentang(1, 10000, PESAN_PAGE).default(1),
  limit: angkaDalamRentang(1, 50, PESAN_LIMIT).default(10),
});

// GET /api/v1/regulations/{slug} (F-02): slug di path dan query yang harus kosong.
export const skemaSlugRegulasi = z.string().regex(POLA_SLUG);
export const skemaQueryTanpaParam = z.strictObject({});

// GET /api/v1/regulations/{slug}/current-version (F-03): hanya date. z.iso.date()
// menolak tanggal kalender mustahil; parameter ganda (array) ditolak karena bukan string.
export const skemaQueryVersiBerlaku = z.strictObject({
  date: z.iso.date({ error: "Tanggal harus berformat YYYY-MM-DD yang sah" }).optional(),
});

// Masukan Server Action tanya. Batas teks diambil dari skema kontrak services/ai agar tidak menyimpang;
// unwrap dua kali membuang nullish (di form field kosong berarti tidak dikirim, bukan null).
const kontrakTanya = skemaPermintaanTanya.shape;

export const skemaTanya = z.strictObject({
  pertanyaan: kontrakTanya.pertanyaan,
  percakapanId: z.uuid().optional(),
  tanggalDipilih: kontrakTanya.tanggal_dipilih.unwrap().unwrap().optional(),
  pilihanDipilih: kontrakTanya.pilihan_dipilih.unwrap().unwrap().optional(),
});

export type MasukanTanya = z.output<typeof skemaTanya>;
