// Modul 14: Lighthouse 5 kali per URL memakai sesi login, karena daftar regulasi tidak bisa dibuka tanpa masuk.
// Dari root repository: node apps/web/scripts/ukur-lh.mjs <awalan> <url> [<awalan> <url> ...]
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";

const ULANGAN = 5, PORT = 9333, FOLDER = "docs/praktikum/perf";
const CHROME = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => p && existsSync(p));

const argumen = process.argv.slice(2);
const sasaran = [];
for (let i = 0; i < argumen.length; i += 2) sasaran.push({ awalan: argumen[i], url: argumen[i + 1] });
if (!CHROME || sasaran.length === 0 || sasaran.some((s) => !s.url)) {
  console.error(CHROME ? "Pakai: ukur-lh.mjs <awalan> <url> [...]" : "Chrome tidak ditemukan.");
  process.exit(2);
}
mkdirSync(FOLDER, { recursive: true });

function ukur({ awalan, url }, n) {
  const dasar = `${FOLDER}/${awalan}-${n}`;
  const json = `${dasar}.report.json`;
  if (!existsSync(json)) {
    // Tanpa tangkapan layar di laporan: repository publik, halaman yang diukur hanya untuk akun kampus.
    const arg = ["--yes", "lighthouse@13", url, `--port=${PORT}`, "--only-categories=performance",
      "--output=json", "--output=html", `--output-path=${dasar}`, "--disable-full-page-screenshot",
      "--skip-audits=screenshot-thumbnails,final-screenshot", "--quiet", "--no-enable-error-reporting"];
    const r = spawnSync("npx", arg, { shell: true, stdio: ["ignore", "inherit", "inherit"] });
    if (!existsSync(json)) throw new Error(`Lighthouse gagal (status ${r.status}).`);
  }
  const hasil = JSON.parse(readFileSync(json, "utf8"));
  if (hasil.runtimeError) {
    rmSync(json);
    throw new Error(`${hasil.runtimeError.code}: jangan minimalkan atau tutupi jendela Chrome, lalu jalankan ulang.`);
  }
  if (new URL(hasil.finalDisplayedUrl).pathname !== new URL(url).pathname) {
    rmSync(json);
    throw new Error(`Terbuka di ${hasil.finalDisplayedUrl}, bukan ${url}. Login dulu di jendela Chrome, lalu ulangi.`);
  }
  if (n > 1) rmSync(`${dasar}.report.html`, { force: true }); // satu laporan HTML per kondisi
}

const halamanMasuk = sasaran.map((s) => new URL("/masuk", s.url).href);
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), "kyrion-lh-modul14")}`,
  "--no-first-run", "--no-default-browser-check", ...(process.env.CHROME_ARGS?.split(" ") ?? []), ...halamanMasuk], { stdio: "ignore" });
try {
  const tanya = createInterface({ input: process.stdin, output: process.stdout });
  await tanya.question("\nLogin di SEMUA tab Chrome yang baru terbuka. Sesudah daftar regulasi tampil di setiap tab, tekan Enter di sini. ");
  tanya.close();
  for (const s of sasaran) {
    for (let n = 1; n <= ULANGAN; n++) {
      ukur(s, n);
      console.log(`${s.awalan} ${n}/${ULANGAN} selesai`);
    }
  }
} finally {
  chrome.kill();
}
