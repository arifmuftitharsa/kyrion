// Mengukur INP dengan interaksi sungguhan di Chrome (Lighthouse mode timespan, CPU diperlambat 4 kali).
// Dari root repository: node docs/evaluasi/alat/ukur-inp.mjs <folder-hasil>
// Tidak pernah mengirim formulir: tidak ada pertanyaan ke asisten dan tidak ada permintaan kode OTP.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const ASAL = process.env.ASAL ?? "https://kyrion.app", ULANGAN = 5;
const CHROME = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => p && existsSync(p));
const folder = process.argv[2];
if (!folder || !CHROME) { console.error(!folder ? "Folder hasil belum disebut." : "Chrome tidak ditemukan."); process.exit(2); }
mkdirSync(folder, { recursive: true });

// Pustaka dipasang di folder sementara, bukan di proyek.
const alat = join(tmpdir(), "kyrion-alat-inp");
mkdirSync(alat, { recursive: true });
if (!existsSync(join(alat, "node_modules/lighthouse"))) {
  console.log("Memasang Lighthouse dan puppeteer-core di folder sementara...");
  writeFileSync(join(alat, "package.json"), "{}");
  const r = spawnSync("npm install --no-audit --no-fund lighthouse@13.9.1 puppeteer-core@24", { cwd: alat, shell: true, stdio: "inherit" });
  if (r.status) process.exit(1);
}
const muat = (p) => import(pathToFileURL(join(alat, "node_modules", p)).href);
const { startTimespan } = await muat("lighthouse/core/index.js");
const { default: puppeteer } = await muat("puppeteer-core/lib/esm/puppeteer/puppeteer-core.js");

const jeda = (ms) => new Promise((s) => setTimeout(s, ms));
const ketik = async (p, pemilih, teks) => {
  await p.click(pemilih); await p.type(pemilih, teks, { delay: 60 });
  for (let i = 0; i < teks.length; i++) await p.keyboard.press("Backspace", { delay: 20 });
};
const pilihBerikutnya = async (p, pemilih) => {
  await p.click(pemilih); await jeda(300);
  await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await jeda(1200);
};
const HALAMAN = [
  ["masuk", "/masuk", false, (p) => ketik(p, "input[type=email]", "contoh@contoh.id")],
  ["beranda", "/", true, async (p) => {
    await ketik(p, "input[name=cari]", "peraturan"); await jeda(1200);
    for (let i = 0; i < 3; i++) await pilihBerikutnya(p, "select[name=kategori]");
  }],
  ["detail", "/regulasi/peraturan-akademik-universitas-pertamina", true, async (p) => {
    for (const nama of ["dari", "ke"]) await pilihBerikutnya(p, `select[name=${nama}]`);
  }],
  ["tanya", "/tanya", true, (p) => ketik(p, "textarea", "berapa sks maksimal")],
];

const peramban = await puppeteer.launch({ executablePath: CHROME, headless: false, defaultViewport: null,
  userDataDir: process.env.PROFIL ?? mkdtempSync(join(tmpdir(), "kyrion-inp-")), args: process.env.CHROME_ARGS?.split(" ") ?? [] });
const baris = [];
try {
  const anggota = (await peramban.pages())[0];
  const tamu = await (await peramban.createBrowserContext()).newPage(); // tetap tanpa sesi walau PROFIL sudah login
  let sudahLogin = false;
  for (const [nama, jalur, login, aksi] of HALAMAN) {
    const p = login ? anggota : tamu;
    await p.bringToFront();
    if (login && !sudahLogin) {
      await p.goto(`${ASAL}/masuk`);
      const tanya = createInterface({ input: process.stdin, output: process.stdout });
      await tanya.question("\nLogin ke Kyrion di jendela Chrome yang terbuka, kecuali kalau sudah masuk. Sesudah daftar regulasi tampil, tekan Enter di sini. ");
      tanya.close(); sudahLogin = true;
    }
    const nilai = [];
    for (let n = 1; n <= ULANGAN; n++) {
      await p.goto(ASAL + jalur, { waitUntil: "networkidle0" });
      if (new URL(p.url()).pathname !== jalur) throw new Error(`${jalur} terbuka di ${p.url()}`);
      const rentang = await startTimespan(p, { config: { extends: "lighthouse:default", settings: {
        onlyAudits: ["interaction-to-next-paint"], formFactor: "desktop", screenEmulation: { disabled: true }, throttlingMethod: "devtools",
        throttling: { cpuSlowdownMultiplier: 4, requestLatencyMs: 0, downloadThroughputKbps: 0, uploadThroughputKbps: 0 } } } });
      await aksi(p); await jeda(500);
      const { lhr } = await rentang.endTimespan();
      const inp = lhr.audits["interaction-to-next-paint"];
      if (typeof inp?.numericValue !== "number") throw new Error(`${nama} ${n}: tidak ada interaksi tercatat (${inp?.errorMessage ?? inp?.scoreDisplayMode})`);
      writeFileSync(join(folder, `inp-${nama}-${n}.json`), JSON.stringify(lhr));
      nilai.push(Math.round(inp.numericValue)); console.log(`${nama} ${n}/${ULANGAN}: ${nilai.at(-1)} ms`);
    }
    const urut = [...nilai].sort((a, b) => a - b);
    baris.push(`| ${jalur} | ${urut[Math.floor(ULANGAN / 2)]} (${urut[0]}-${urut.at(-1)}) | ${nilai.join(", ")} |`);
  }
  const teks = [`INP, median dari ${ULANGAN} (terendah-tertinggi), CPU diperlambat 4 kali. ${ASAL}`, `Selesai ${new Date().toISOString()}; ${await peramban.version()}; Lighthouse 13.9.1`,
    "", "| Halaman | INP (ms) | Setiap pengukuran |", "|---|---|---|", ...baris, ""].join("\n");
  writeFileSync(join(folder, "ringkasan-inp.md"), teks); console.log("\n" + teks);
} finally { await peramban.close(); }
