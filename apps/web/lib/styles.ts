export type RagamTombol = "utama" | "garis" | "polos" | "bahaya";

const DASAR_TOMBOL =
  "inline-flex items-center justify-center gap-2 rounded-lg border text-sm font-medium transition-colors " +
  "aria-disabled:cursor-progress";

const RAGAM_TOMBOL: Record<RagamTombol, string> = {
  utama: "border-transparent bg-ink text-white hover:bg-ink-hover",
  garis: "border-line-2 bg-surface text-ink hover:bg-fill",
  polos: "border-transparent text-ink-2 hover:bg-fill hover:text-ink",
  bahaya: "border-transparent bg-red text-white hover:bg-red-ink",
};

/** Dipakai tombol dan tautan yang setara supaya tampil sama; `diFormulir` membuatnya setinggi isian. */
export const kelasTombol = (ragam: RagamTombol, diFormulir = false) =>
  `${DASAR_TOMBOL} ${RAGAM_TOMBOL[ragam]} ${diFormulir ? "min-h-isian" : "min-h-kontrol"} whitespace-nowrap px-3.5`;

/** Tombol yang hanya berisi ikon; namanya wajib lewat aria-label. */
export const KELAS_TOMBOL_IKON = `${DASAR_TOMBOL} ${RAGAM_TOMBOL.polos} size-kontrol shrink-0`;

/** Baris daftar dan tabel. Bila memuat TautanBaris, seluruh barisnya bisa diklik dan disorot sampai lewat teksnya. */
export const KELAS_BARIS =
  "relative isolate before:absolute before:-inset-x-2 before:inset-y-0 before:-z-1 before:rounded-[0.625rem] " +
  "before:bg-fill before:opacity-0 hover:has-[[data-baris]]:before:opacity-100 " +
  "has-[[data-baris]:focus-visible]:before:opacity-100 has-[[data-baris]:focus-visible]:before:outline-2 " +
  "has-[[data-baris]:focus-visible]:before:-outline-offset-2 has-[[data-baris]:focus-visible]:before:outline-blue " +
  "@2xl/isi:before:-inset-x-3";

/** Selebar formulir, dengan jarak yang sama antara semua isiannya. */
export const KELAS_FORMULIR = "grid max-w-144 grid-cols-1 gap-5.5";
