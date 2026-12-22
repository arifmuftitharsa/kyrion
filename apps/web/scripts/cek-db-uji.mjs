// Penjaga db:uji: reset menghapus seluruh data, jadi hanya lanjut bila targetnya database uji.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const DATABASE_UJI = "kyrion_uji";

// Pesan sengaja tanpa URL atau nilai variabel: URL memuat kata sandi.
function tolak(alasan) {
  console.error(`cek-db-uji: ${alasan}`);
  process.exit(1);
}

let isi;
try {
  isi = readFileSync(process.argv[2] ?? ".env.test", "utf8");
} catch {
  tolak("berkas env uji tidak bisa dibaca");
}

const { DATABASE_URL: url } = parseEnv(isi);
if (!url) tolak("DATABASE_URL tidak ada");
// dotenv-cli memekarkan "$", sehingga nilai yang dipakai Prisma bisa berbeda dari yang diperiksa.
if (url.includes("$")) tolak("DATABASE_URL tidak boleh memuat $");
if (!URL.canParse(url)) tolak("DATABASE_URL tidak bisa di-parse");
if (new URL(url).pathname !== `/${DATABASE_UJI}`) tolak(`nama database harus ${DATABASE_UJI}`);
console.log(`cek-db-uji: target ${DATABASE_UJI}`);
