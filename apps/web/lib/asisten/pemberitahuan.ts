// Pemberitahuan privasi asisten: layanan Gemini tidak berbayar (ADR-0002), dan Admin dapat membaca percakapan
// (F-43, F-47).

/** Sebelum pertanyaan pertama dikirim: lengkap. */
export const CATATAN_PERCAKAPAN_BARU =
  "Pertanyaan dikirim ke Gemini versi gratis dan dapat dibaca Admin, juga setelah percakapan dihapus. " +
  "Jangan mengetik data pribadi. Jawaban asisten bukan dokumen resmi.";

/** Selama percakapan berjalan: satu baris pengingat. */
export const CATATAN_PERCAKAPAN =
  "Dapat dibaca Admin. Jangan mengetik data pribadi. Jawaban asisten bukan dokumen resmi.";

/** Di dialog hapus. */
export const AKIBAT_HAPUS = "Percakapan ini hilang dari daftar Anda. Admin tetap dapat membacanya.";
