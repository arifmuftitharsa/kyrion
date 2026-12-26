// Uji negatif terhadap server yang sudah terpasang (PROTOKOL bagian 1): akses, header, sesi, kepemilikan percakapan,
// dan batas laju masuk. Dari root repository: node docs/evaluasi/alat/uji-keamanan.mjs <folder-hasil>
// Tidak mengubah data dan tidak mengirim email: permintaan tulisnya sengaja tidak sah, dan alamat OTP-nya bukan email kampus.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const ASAL = process.env.ASAL ?? "https://kyrion.app", PUBLIK = ASAL.startsWith("https:");
const CHROME = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => p && existsSync(p));
const folder = process.argv[2];
if (!folder || !CHROME) { console.error(!folder ? "Folder hasil belum disebut." : "Chrome tidak ditemukan."); process.exit(2); }
mkdirSync(folder, { recursive: true });

const ID = "00000000-0000-4000-8000-000000000999"; // tidak ada di basis data
const HALAMAN = ["/", "/akun/sesi", "/tanya", `/tanya/${ID}`, "/regulasi/tidak-ada"];
const ADMIN = readdirSync("apps/web/app/admin", { recursive: true }).filter((f) => f.endsWith("page.tsx"))
  .map((f) => `/admin/${dirname(f).split(sep).join("/")}`.replaceAll("[slug]", "tidak-ada").replace(/\[\w+\]/g, ID)).sort();
const API_BACA = ["/api/v1/regulations", "/api/v1/regulations/tidak-ada", "/api/v1/regulations/tidak-ada/current-version",
  "/api/v1/categories", `/api/v1/categories/${ID}`, `/api/v1/categories/${ID}/regulations`, "/api/v1/sessions"];
const API_TULIS = [["POST", `/api/v1/regulations/tidak-ada/versions/${ID}/approval`], ["POST", "/api/v1/categories"],
  ["PATCH", `/api/v1/categories/${ID}`], ["DELETE", `/api/v1/categories/${ID}`], ["DELETE", `/api/v1/sessions/${ID}`]];
const METRIK = [["POST", "/api/v1/vitals"]]; // sengaja tanpa login, tetapi Origin dan isinya tetap diperiksa

const hasil = [];
/** Satu baris laporan: `kasus` berisi [nama, nilai yang didapat], lulus bila semuanya sama dengan harapan. */
const catat = (periksa, harapan, kasus) => {
  const salah = kasus.filter(([, nilai]) => nilai !== harapan);
  const ringkas = salah.length ? salah.map(([nama, nilai]) => `${nama}: ${nilai}`).join("; ") : `${kasus.length} dari ${kasus.length}`;
  hasil.push([periksa, harapan, ringkas, salah.length || !kasus.length ? "GAGAL" : "Lulus"]);
  console.log(`${hasil.at(-1)[3].padEnd(6)}${periksa}: ${ringkas}`);
};
const minta = (jalur, opsi = {}) => fetch(ASAL + jalur, { redirect: "manual", ...opsi });
// Satu per satu dengan jeda, supaya tidak tertahan batas laju umum Nginx (20 permintaan per detik).
const semua = async (daftar, nilai) => {
  const kasus = [];
  for (const x of daftar) { kasus.push([Array.isArray(x) ? x.join(" ") : x, await nilai(x)]); await new Promise((s) => setTimeout(s, 60)); }
  return kasus;
};
const kirim = (metode, jalur, asal, isi = {}) => minta(jalur, { method: metode, body: JSON.stringify(isi),
  headers: { "content-type": "application/json", ...(asal && { origin: asal }) } });
const status = async (janji) => String((await janji).status);

// 1. Tanpa login.
const keMasuk = async (jalur) => { const r = await minta(jalur); return `${r.status} ke ${new URL(r.headers.get("location") ?? "/", ASAL).pathname}`; };
catat("Halaman umum tanpa login", "307 ke /masuk", await semua(HALAMAN, keMasuk));
catat("Halaman Admin tanpa login", "307 ke /masuk", await semua(ADMIN, keMasuk));
catat("Unduhan PDF tanpa login", "307 ke /masuk", await semua([`/admin/regulasi/tidak-ada/versi/${ID}/berkas`], keMasuk));
catat("API baca tanpa login", "401", await semua(API_BACA, (j) => status(minta(j))));
catat("API tulis tanpa login", "401", await semua(API_TULIS, ([m, j]) => status(kirim(m, j, ASAL))));
catat("API tulis tanpa header Origin", "403", await semua([...API_TULIS, ...METRIK], ([m, j]) => status(kirim(m, j))));
catat("API tulis dari situs lain", "403", await semua([...API_TULIS, ...METRIK], ([m, j]) => status(kirim(m, j, "https://situs-lain.example"))));
catat("Metrik yang tidak sah", "422", await semua(METRIK, ([m, j]) => status(kirim(m, j, ASAL))));
catat("Pemeriksaan kesehatan tanpa rincian", '200 {"status":"ok"}', await semua(["/api/health"], async (j) => { const r = await minta(j); return `${r.status} ${await r.text()}`; }));
catat("Endpoint yang tidak dibuka", "404", await semua(["/api/tidak-ada", "/api/auth/get-session", "/api/auth/list-sessions"], (j) => status(minta(j))));

// 2. Header dan HTTPS.
const kepala = (await minta("/masuk")).headers;
const CSP = ["default-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'"];
catat("Header keamanan di /masuk", "ada", [
  ...[["x-content-type-options", "nosniff"], ["x-frame-options", "DENY"], ["referrer-policy", "strict-origin-when-cross-origin"],
    ["permissions-policy", "camera=(), microphone=(), geolocation=()"], ...(PUBLIK ? [["strict-transport-security", "max-age=31536000"]] : [])]
    .map(([nama, isi]) => [nama, kepala.get(nama) === isi ? "ada" : String(kepala.get(nama))]),
  ...CSP.map((isi) => [`csp ${isi}`, (kepala.get("content-security-policy") ?? "").includes(isi) ? "ada" : "tidak ada"]),
]);
catat("Versi server tidak disebut", "tidak", [["x-powered-by", kepala.has("x-powered-by") ? "ya" : "tidak"],
  ["server", /\d/.test(kepala.get("server") ?? "") ? "ya" : "tidak"]]);
if (PUBLIK) {
  const r = await fetch(`${ASAL.replace("https:", "http:")}/masuk`, { redirect: "manual" });
  catat("HTTP dialihkan ke HTTPS", `301 ke ${ASAL}/masuk`, [["/masuk", `${r.status} ke ${r.headers.get("location")}`]]);
}

// 3. Sebagai Admin, di jendela Chrome. Pustaka dipasang di folder sementara, sama dengan ukur-inp.mjs.
const alat = join(tmpdir(), "kyrion-alat-inp");
mkdirSync(alat, { recursive: true });
if (!existsSync(join(alat, "node_modules/puppeteer-core"))) {
  writeFileSync(join(alat, "package.json"), "{}");
  if (spawnSync("npm install --no-audit --no-fund lighthouse@13.9.1 puppeteer-core@24", { cwd: alat, shell: true, stdio: "inherit" }).status) process.exit(1);
}
const { default: puppeteer } = await import(pathToFileURL(join(alat, "node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js")).href);
const peramban = await puppeteer.launch({ executablePath: CHROME, headless: false, defaultViewport: null,
  userDataDir: process.env.PROFIL ?? mkdtempSync(join(tmpdir(), "kyrion-uji-")), args: process.env.CHROME_ARGS?.split(" ") ?? [] });
try {
  const p = (await peramban.pages())[0];
  await p.goto(`${ASAL}/masuk`);
  const tanya = createInterface({ input: process.stdin, output: process.stdout });
  await tanya.question("\nLogin ke Kyrion sebagai Admin di jendela Chrome yang terbuka, kecuali kalau sudah masuk. Sesudah daftar regulasi tampil, tekan Enter di sini. ");
  tanya.close();
  const buka = async (jalur) => String((await p.goto(ASAL + jalur)).status());

  // Hanya nama dan sifatnya; nilai cookie tidak pernah dicetak.
  const sesi = (await peramban.cookies()).filter((c) => c.name.includes("session_token"));
  catat("Cookie sesi", "HttpOnly, Lax" + (PUBLIK ? ", Secure" : ""), sesi.map((c) =>
    [c.name, [c.httpOnly && "HttpOnly", c.sameSite, c.secure && "Secure"].filter(Boolean).join(", ")]));

  // Alamat akhirnya ikut diperiksa: tanpa sesi, halaman masuk juga dijawab 200.
  const admin = "/admin/percakapan";
  catat("Halaman Admin sebagai Admin", `200 di ${admin}`, [[admin, `${await buka(admin)} di ${new URL(p.url()).pathname}`]]);
  const sendiri = await p.$$eval('nav a[href^="/tanya/"]', (a) => a.map((x) => x.pathname.split("/").pop()));
  const lain = (await p.$$eval('main a[href^="/admin/percakapan/"]', (a) => a.map((x) => x.pathname.split("/").pop())))
    .filter((id) => !sendiri.includes(id));
  const periksa = [];
  for (const id of lain.slice(0, 5)) periksa.push([`percakapan ${periksa.length + 1}`, await buka(`/tanya/${id}`)]);
  if (periksa.length) catat("Percakapan milik orang lain dibuka lewat alamatnya", "404", periksa);
  else console.log("Lewat Percakapan milik orang lain: belum ada percakapan pengguna lain.");
  catat("Percakapan yang tidak ada", "404", [["id acak", await buka(`/tanya/${ID}`)]]);
} finally { await peramban.close(); }

// 4. Batas laju masuk, terakhir karena alamat IP ini tidak bisa meminta kode selama satu menit sesudahnya. Kalau
// diulang sebelum satu menit, permintaan pertamanya sudah dijawab 429.
const kode = [];
for (let n = 1; n <= 4; n++) kode.push([`permintaan ${n}`, await status(kirim("POST", "/api/auth/email-otp/send-verification-otp", ASAL, { email: "uji@contoh.example", type: "sign-in" }))]);
catat("Email di luar kampus ditolak", "400", kode.slice(0, 3));
catat("Permintaan kode ke-4 dalam satu menit ditahan", "429", kode.slice(3));

const gagal = hasil.filter((h) => h[3] === "GAGAL").length;
const teks = [`Uji keamanan ${ASAL}, selesai ${new Date().toISOString()}. ${hasil.length - gagal} dari ${hasil.length} pemeriksaan lulus.`, "",
  "| Pemeriksaan | Harapan | Hasil | Status |", "|---|---|---|---|", ...hasil.map((h) => `| ${h.join(" | ")} |`), ""].join("\n");
writeFileSync(join(folder, "ringkasan-keamanan.md"), teks);
console.log("\n" + teks);
process.exit(gagal ? 1 : 0);
