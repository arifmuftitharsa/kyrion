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
