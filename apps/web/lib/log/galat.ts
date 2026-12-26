/** Kode galat berupa konstanta, misalnya P2022 (Prisma) atau ENOENT (Node); selain itu diabaikan. */
const KODE = /^[A-Z][A-Z0-9_]{1,39}$/;

/**
 * Mencatat galat tanpa isinya. Pesan dan stack bisa memuat isi percakapan, data pengguna, query, atau DSN, jadi yang
 * dicatat hanya nama kelas dan kodenya (T-22). Galat yang ditangkap kode aplikasi dicatat lewat fungsi ini; ESLint
 * menolak console di luar lib/log. Galat yang tidak tertangkap dicetak Next.js sendiri.
 */
export function catatGalat(konteks: string, galat: unknown): void {
  console.error(`${konteks}:`, ringkas(galat));
}

function ringkas(galat: unknown): string {
  if (!(galat instanceof Error)) return "galat tidak dikenal";
  const kode = "code" in galat && typeof galat.code === "string" && KODE.test(galat.code) ? galat.code : null;
  return kode ? `${galat.name} ${kode}` : galat.name;
}
