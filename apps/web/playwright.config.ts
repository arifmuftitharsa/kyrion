import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseEnv } from "node:util";
import { defineConfig, devices } from "@playwright/test";

// Penjaga dijalankan sebelum apa pun: keluar 1 (lalu melempar) bila .env.test tidak ada
// atau targetnya bukan database uji, sehingga server tidak pernah menyala.
execFileSync(process.execPath, [path.join(__dirname, "scripts/cek-db-uji.mjs")], {
  cwd: __dirname,
  stdio: ["ignore", "ignore", "inherit"],
});
const bacaEnv = (nama: string) => parseEnv(readFileSync(path.join(__dirname, nama), "utf8"));

// Variabel yang tidak didefinisikan akan diisi Next dari .env.local.
const envUji = bacaEnv(".env.test");
const belumAda = Object.keys(bacaEnv(".env.test.example")).filter((nama) => !Object.hasOwn(envUji, nama));
if (belumAda.length > 0) throw new Error(`.env.test belum mendefinisikan: ${belumAda.join(", ")}`);
// Kosong pun jatuh ke folder pengembangan (lib/penyimpanan.ts), jadi diperiksa terpisah.
if (path.resolve(__dirname, envUji.KYRION_STORAGE_DIR || "storage") === path.join(__dirname, "storage")) {
  throw new Error("KYRION_STORAGE_DIR di .env.test harus diisi dan bukan storage pengembangan");
}
// Kunci sekali pakai dari kunci.setup.ts. Lokasinya tetap, dan nilai di .env.test diabaikan,
// karena folder ini dihapus setiap kali uji dijalankan.
const FOLDER_KUNCI = path.join(tmpdir(), "kyrion-kunci-uji");
// .env.test menimpa variabel shell; server web mewarisi process.env ini. Layanan asistennya tiruan, jadi uji ini
// tidak pernah memanggil Gemini.
const PORT_ASISTEN = 3101; // sama dengan e2e/asisten-tiruan.ts
Object.assign(process.env, envUji, {
  KYRION_AI_URL: `http://127.0.0.1:${PORT_ASISTEN}`,
  KYRION_AI_TOKEN: "token-tiruan-khusus-uji-peramban-0000",
  KYRION_MASTER_KEY_FILE: path.join(FOLDER_KUNCI, "master.key"),
  KYRION_SIGNING_KEY_FILE: path.join(FOLDER_KUNCI, "signing.pem"),
  KYRION_KEYRING_FILE: path.join(FOLDER_KUNCI, "keyring.json"),
});

const BASE_URL = "http://localhost:3100";
const SESI_BERAKHIR = /sesi-berakhir\.spec\.ts/;
// Alurnya cukup diuji di Chromium; tata letaknya juga di dua mesin lain. Hanya di CI, supaya di laptop cukup satu
// peramban yang dipasang.
const PERAMBAN_LAIN = process.env.CI
  ? [
      { name: "firefox", use: devices["Desktop Firefox"] },
      { name: "webkit", use: devices["Desktop Safari"] },
    ]
  : [];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: BASE_URL, trace: "on-first-retry" },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    { name: "chromium", testIgnore: SESI_BERAKHIR, use: { ...devices["Desktop Chrome"] }, dependencies: ["setup"] },
    ...PERAMBAN_LAIN.map((p) => ({ ...p, testMatch: /tampilan\.spec\.ts/, dependencies: ["setup"] })),
    // Terakhir, karena menghabiskan sesi Admin yang dipakai uji lain.
    {
      name: "sesi-berakhir",
      testMatch: SESI_BERAKHIR,
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["chromium", ...PERAMBAN_LAIN.map((p) => p.name)],
    },
  ],
  webServer: [
    { command: "npx tsx e2e/asisten-tiruan.ts", port: PORT_ASISTEN, reuseExistingServer: false },
    {
      command: "npm run build && npm run start -- -p 3100",
      url: BASE_URL,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
