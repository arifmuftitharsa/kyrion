// Formatter dibuat sekali lalu dipakai ulang agar tidak membuat objek Intl
// di setiap render. timeZone "UTC" wajib: tanpa itu server dan browser bisa
// menghasilkan tanggal berbeda (zona waktu berbeda) dan memicu hydration mismatch.
const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** Mengubah "2025-08-01" menjadi "1 Agustus 2025". */
export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(`${iso}T00:00:00Z`));
}

const angkaFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

/** Mengubah ukuran byte menjadi teks, mis. 1258291 menjadi "1,2 MB" (basis 1024). */
export function formatUkuranBerkas(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${angkaFormatter.format(Math.round(bytes / 1024))} KB`;
  return `${angkaFormatter.format(bytes / (1024 * 1024))} MB`;
}

const formatterWaktu = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

/** Mengubah waktu ISO menjadi jam WIB, mis. "24 Des 2026, 08.31". */
export function formatWaktu(iso: string): string {
  return formatterWaktu.format(new Date(iso));
}

const formatterLengkap = (timeZone: string) =>
  new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "medium", timeZone });
const formatterWib = formatterLengkap("Asia/Jakarta");
const formatterUtc = formatterLengkap("UTC");

/** Waktu sampai detik, mis. "24 Des 2026, 02.02.14". Zonanya ditulis pemanggil di labelnya. */
export const formatWaktuLengkap = {
  wib: (waktu: Date) => formatterWib.format(waktu),
  utc: (waktu: Date) => formatterUtc.format(waktu),
};

const formatterJam = new Intl.DateTimeFormat("id-ID", { timeStyle: "short", timeZone: "Asia/Jakarta" });

/** Jam WIB saja, mis. "08.31". */
export function formatJam(iso: string): string {
  return formatterJam.format(new Date(iso));
}
