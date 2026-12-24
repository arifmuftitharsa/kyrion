// Kelas fokus halaman lama; komponen baru memakai cincin fokus bawaan di globals.css.
export const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2";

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
