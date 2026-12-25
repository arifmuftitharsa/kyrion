// Mengukur empat halaman Kyrion dengan Lighthouse (PROTOKOL bagian 1). Dari root repository:
// node docs/evaluasi/alat/ukur-lighthouse.mjs <folder-hasil>
// PROFIL: folder profil Chrome yang dipakai bergantian oleh ketiga alat di folder ini, supaya cukup login sekali. Alat ini
// dijalankan pertama, karena /masuk harus diukur sebelum login.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";

const VERSI = "13.9.1", PORT = 9333, ULANGAN = Number(process.env.ULANGAN ?? 5);
const ASAL = process.env.ASAL ?? "https://kyrion.app";
const CHROME = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => p && existsSync(p));
const HALAMAN = [["masuk", "/masuk", false], ["beranda", "/", true],
  ["detail", "/regulasi/peraturan-akademik-universitas-pertamina", true], ["tanya", "/tanya", true]];
const folder = process.argv[2];
if (!folder || !CHROME) { console.error(!folder ? "Folder hasil belum disebut." : "Chrome tidak ditemukan."); process.exit(2); }
mkdirSync(folder, { recursive: true });

const ukur = (nama, jalur, emulasi, n) => {
  const berkas = join(folder, `${nama}-${emulasi}-${n}.json`);
  if (!existsSync(berkas)) {
    const arg = ["--yes", `lighthouse@${VERSI}`, ASAL + jalur, `--port=${PORT}`, "--output=json", `--output-path="${berkas}"`,
      "--only-categories=performance,accessibility", "--quiet", ...(emulasi === "desktop" ? ["--preset=desktop"] : [])];
    const r = spawnSync("npx", arg, { shell: true, stdio: ["ignore", "ignore", "pipe"], encoding: "utf8" });
    if (!existsSync(berkas)) throw new Error(`Lighthouse gagal (${r.status}): ${(r.stderr ?? "").slice(-600)}`);
  }
  const h = JSON.parse(readFileSync(berkas, "utf8"));
  if (h.runtimeError || new URL(h.finalDisplayedUrl).pathname !== jalur)
    throw new Error(`${berkas} tidak sah: ${h.runtimeError?.code ?? `terbuka di ${h.finalDisplayedUrl}`}. Hapus berkas itu, lalu ulangi.`);
  const a = (id) => h.audits[id].numericValue;
  return { halaman: nama, emulasi, n, performa: Math.round(h.categories.performance.score * 100),
    aksesibilitas: Math.round(h.categories.accessibility.score * 100), LCP_ms: Math.round(a("largest-contentful-paint")),
    CLS: Number(a("cumulative-layout-shift").toFixed(3)), TBT_ms: Math.round(a("total-blocking-time")),
    waktu: h.fetchTime, lighthouse: h.lighthouseVersion, peramban: h.environment.hostUserAgent };
};
const median = (x) => [...x].sort((a, b) => a - b)[Math.floor(x.length / 2)];

const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${process.env.PROFIL ?? mkdtempSync(join(tmpdir(), "kyrion-lh-"))}`,
  "--no-first-run", "--no-default-browser-check", ...(process.env.CHROME_ARGS?.split(" ") ?? []), `${ASAL}/masuk`], { stdio: "ignore" });
const hasil = [];
try {
  await new Promise((s) => setTimeout(s, 4000));
  let sudahLogin = false;
  for (const [nama, jalur, login] of HALAMAN) {
    if (login && !sudahLogin) {
      const tanya = createInterface({ input: process.stdin, output: process.stdout });
      await tanya.question("\nLogin ke Kyrion di jendela Chrome yang baru terbuka, kecuali kalau sudah masuk. Sesudah daftar regulasi tampil, tekan Enter di sini. ");
      tanya.close(); sudahLogin = true;
    }
    for (const emulasi of ["mobile", "desktop"]) for (let n = 1; n <= ULANGAN; n++) {
      hasil.push(ukur(nama, jalur, emulasi, n)); console.log(`${nama} ${emulasi} ${n}/${ULANGAN} selesai`);
    }
  }
} finally { chrome.kill(); }

const KOLOM = ["performa", "aksesibilitas", "LCP_ms", "CLS", "TBT_ms"];
const ringkas = HALAMAN.flatMap(([nama]) => ["mobile", "desktop"].map((emulasi) => {
  const b = hasil.filter((h) => h.halaman === nama && h.emulasi === emulasi);
  return `| ${nama} | ${emulasi} | ${KOLOM.map((k) => { const x = b.map((h) => h[k]); return `${median(x)} (${Math.min(...x)}-${Math.max(...x)})`; }).join(" | ")} |`;
}));
const teks = [`Median dari ${ULANGAN} pengukuran (terendah-tertinggi). ${ASAL}`, `Mulai ${hasil[0].waktu}, selesai ${hasil.at(-1).waktu}`,
  `Lighthouse ${hasil[0].lighthouse}; ${hasil[0].peramban}`, "", `| Halaman | Emulasi | ${KOLOM.join(" | ")} |`, "|---|---|---|---|---|---|---|", ...ringkas,
  "", "Setiap pengukuran:", "", `| Halaman | Emulasi | Ke | ${KOLOM.join(" | ")} | Waktu (UTC) |`, "|---|---|---|---|---|---|---|---|---|",
  ...hasil.map((h) => `| ${[h.halaman, h.emulasi, h.n, ...KOLOM.map((k) => h[k]), h.waktu].join(" | ")} |`), ""].join("\n");
writeFileSync(join(folder, "ringkasan.md"), teks); console.log("\n" + teks);
