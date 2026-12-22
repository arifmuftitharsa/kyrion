// CLI sekali jalan: bukti pengiriman ke Mailtrap (Sandbox atau Sending).
// Jalankan dari apps/web: npx tsx --conditions=react-server scripts/kirim-email-uji.ts [penerima]
// [penerima] wajib untuk mailtrap-sending; diabaikan untuk mailtrap.
// Flag --conditions=react-server dibutuhkan karena lib/email/index.ts memuat "server-only",
// yang melempar galat kecuali kondisi `react-server` aktif (pola sama dengan backfill integritas).
// PERINGATAN: tiap eksekusi mengirim satu pesan dan memakai kuota Mailtrap.
// Skrip hanya untuk EMAIL_ADAPTER=mailtrap atau mailtrap-sending dan tidak pernah mencetak
// isi email, penerima, atau nilai env.
import { loadEnvConfig } from "@next/env";
import { getPengirimEmail } from "../lib/email/index";
import { GalatKonfigurasiEmail } from "../lib/email/konfigurasi";
import { GalatPengirimEmail } from "../lib/email/pengirim";

loadEnvConfig(process.cwd());

function gagal(pesan: string): number {
  console.error(pesan);
  return 1;
}

/** Satu baris yang aman dicetak: hanya nama kelas, alasan/status, atau nama variabel. */
function ringkasGalat(error: unknown): string {
  if (error instanceof GalatPengirimEmail) {
    return `${error.name}: ${error.alasan}${error.status === undefined ? "" : ` (HTTP ${error.status})`}`;
  }
  if (error instanceof GalatKonfigurasiEmail) {
    return `${error.name}: ${error.variabel.join(", ")}`;
  }
  return error instanceof Error ? error.name : "Galat tidak dikenal";
}

async function main(): Promise<number> {
  if (process.env.NODE_ENV === "production") {
    return gagal("Ditolak: skrip ini tidak boleh berjalan dengan NODE_ENV=production.");
  }
  const adapter = process.env.EMAIL_ADAPTER;
  if (adapter !== "mailtrap" && adapter !== "mailtrap-sending") {
    return gagal('Ditolak: skrip ini hanya untuk EMAIL_ADAPTER="mailtrap" atau "mailtrap-sending".');
  }
  // Alamat rekaan aman di sandbox, tetapi akan bounce pada pengiriman nyata.
  const penerima = adapter === "mailtrap" ? "uji@example.com" : process.argv[2];
  if (!penerima) {
    return gagal("Ditolak: mailtrap-sending butuh alamat penerima sebagai argumen.");
  }

  try {
    await getPengirimEmail().kirim({
      penerima,
      subjek: "Uji pengiriman Kyrion",
      teks: `Uji sekali jalan. Waktu: ${new Date().toISOString()}`,
    });
  } catch (error) {
    return gagal(ringkasGalat(error));
  }

  console.log(
    adapter === "mailtrap"
      ? "Terkirim ke sandbox Mailtrap."
      : "Diterima Mailtrap Sending. Periksa kotak masuk penerima.",
  );
  return 0;
}

main()
  .then((kode) => {
    process.exitCode = kode;
  })
  .catch((error: unknown) => {
    console.error(ringkasGalat(error));
    process.exitCode = 1;
  });
