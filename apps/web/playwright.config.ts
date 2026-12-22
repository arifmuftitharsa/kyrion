import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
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
// .env.test menimpa variabel shell; server web mewarisi process.env ini.
Object.assign(process.env, envUji);

const BASE_URL = "http://localhost:3100";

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
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, dependencies: ["setup"] },
  ],
  webServer: {
    command: "npm run build && npm run start -- -p 3100",
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
