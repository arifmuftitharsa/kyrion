import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    ignores: ["components/Tautan.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          name: "next/link",
          importNames: ["default"],
          message: "Pakai components/Tautan. Link bawaan meminta setiap halaman yang tautannya terlihat.",
        },
      ],
    },
  },
  {
    // Log galat hanya lewat lib/log: pesan dan stack bisa memuat data pengguna atau DSN (T-22).
    files: ["app/**", "components/**", "lib/**", "proxy.ts"],
    ignores: [
      "**/*.test.*",
      "lib/log/**",
      "app/error.tsx", // di peramban; hanya mencetak digest
      "app/api/v1/vitals/route.ts", // metrik yang sudah divalidasi, satu objek JSON per baris
      "lib/auth/index.ts", // galat pengiriman email: nama, alasan, dan status saja
      "lib/email/konsol.ts", // pengirim email khusus pengembangan
    ],
    rules: { "no-console": "error" },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    ignores: ["**/*.test.*", "e2e/**", "tests/**"],
    rules: { complexity: ["error", 15] },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Prisma Client hasil prisma generate.
    "generated/**",
  ]),
]);

export default eslintConfig;
