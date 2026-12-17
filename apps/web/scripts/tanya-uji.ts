// CLI sekali jalan: satu pertanyaan ke services/ai. Jalankan dari apps/web:
//   npx tsx --conditions=react-server scripts/tanya-uji.ts "pertanyaan"
// --conditions=react-server membuat "server-only" tidak melempar (pola sama dengan kirim-email-uji.ts).
// Sengaja tidak memuat berkas .env: KYRION_AI_URL dan token berasal dari sesi terminal.
import { randomUUID } from "node:crypto";
import { tanyaAsisten } from "../lib/asisten/klien";
import { muatKonfigurasiAsisten } from "../lib/asisten/konfigurasi";
import { todayInJakarta } from "../lib/domain/tanggal";

async function main(): Promise<number> {
  const pertanyaan = process.argv[2];
  if (!pertanyaan) {
    console.error('Pakai: tanya-uji.ts "pertanyaan"');
    return 1;
  }
  muatKonfigurasiAsisten(process.env); // agar nama variabel yang salah terlihat

  const hasil = await tanyaAsisten({
    permintaan_id: randomUUID(),
    percakapan_id: randomUUID(),
    tanggal_hari_ini: todayInJakarta(new Date()),
    pertanyaan,
  });
  if (!hasil.ok) {
    console.error(`Gagal: ${hasil.kode}`);
    return 1;
  }

  const { status, jawaban, sitasi } = hasil.respons;
  console.log(`Status: ${status}\n${jawaban}`);
  for (const s of sitasi) console.log(`- ${s.regulasi}, versi ${s.versi}, ${s.heading ?? "(tanpa heading)"}`);
  return 0;
}

main()
  .then((kode) => {
    process.exitCode = kode;
  })
  .catch((galat: unknown) => {
    console.error(galat instanceof Error ? `${galat.name}: ${galat.message}` : "Galat tidak dikenal");
    process.exitCode = 1;
  });
