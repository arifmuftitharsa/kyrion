import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { configDefaults, defineConfig } from "vitest/config";

// Env uji integrasi hanya dari .env.test; tanpa berkas itu project unit tetap jalan.
const berkasEnvUji = new URL(".env.test", import.meta.url);
const envUji = existsSync(berkasEnvUji) ? parseEnv(readFileSync(berkasEnvUji, "utf8")) : {};

export default defineConfig({
  // Alias "@/" dibaca dari "paths" di tsconfig.json (fitur bawaan Vite, tanpa paket tambahan).
  resolve: { tsconfigPaths: true },
  // Vite tidak boleh memuat .env atau .env.local.
  envDir: false,
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["{lib,app,components}/**/*.test.{ts,tsx}", "proxy.test.ts"],
          exclude: [...configDefaults.exclude, "**/*.integration.test.ts"],
          // Unit hanya sisi TS: variabel shell tidak boleh menyalakan sisi SQL tanpa penjaga.
          env: { KYRION_TEST_DATABASE_URL: "" },
        },
      },
      {
        extends: true,
        test: {
          name: "integrasi",
          include: [
            "lib/**/*.integration.test.ts",
            "lib/domain/versi-berlaku.kasus.test.ts",
            "tests/integrasi/**/*.test.ts",
          ],
          fileParallelism: false,
          setupFiles: ["tests/setup-integrasi.ts"],
          // Nilai kosong menimpa variabel shell, sehingga hanya .env.test yang berlaku.
          env: { DATABASE_URL: "", KYRION_UJI_DB_URL: "", KYRION_TEST_DATABASE_URL: "", ...envUji },
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["lib/**/*.ts", "app/**/actions.ts"],
      exclude: ["lib/prisma.ts", "lib/auth/index.ts", "**/*.test.{ts,tsx}"],
      reporter: ["text", "html"],
      thresholds: { lines: 70, branches: 60 },
    },
  },
});
