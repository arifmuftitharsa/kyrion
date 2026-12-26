import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Spesifikasi API tidak boleh tertinggal dari kode, dan sebaliknya.
const AKAR_API = new URL("../../app/api/", import.meta.url);
/** Bukan operasi API Kyrion: pintu Better Auth, dan penangkap jalur yang tidak dikenal. */
const DILEWATI = ["auth/[...all]/route.ts", "[[...jalur]]/route.ts"];
const SPESIFIKASI = new URL("../../../../docs/api/openapi.yaml", import.meta.url);

/** Misalnya "GET /regulations/{slug}", dari nama fungsi yang diekspor setiap route.ts. Awalan v1 ada di `servers`. */
function operasiDiKode(): string[] {
  return readdirSync(AKAR_API, { recursive: true, encoding: "utf8" })
    .map((berkas) => berkas.replaceAll("\\", "/"))
    .filter((berkas) => berkas.endsWith("/route.ts") && !DILEWATI.includes(berkas))
    .flatMap((berkas) => {
      const alamat = berkas
        .slice(0, -"/route.ts".length)
        .replace(/^v1\//, "")
        .replace(/\[(\w+)\]/g, "{$1}");
      const isi = readFileSync(new URL(berkas, AKAR_API), "utf8");
      return [...isi.matchAll(/^export async function (GET|POST|PUT|PATCH|DELETE)\b/gm)].map(
        (m) => `${m[1]} /${alamat}`,
      );
    })
    .sort();
}

/** Dibaca per baris: alamat menjorok dua spasi, metodenya empat. */
function operasiDiSpesifikasi(): string[] {
  const bagianPaths = readFileSync(SPESIFIKASI, "utf8")
    .split(/^paths:\s*$/m)[1]
    .split(/^\S/m)[0];
  let alamat = "";
  return bagianPaths
    .split("\n")
    .flatMap((baris) => {
      alamat = baris.match(/^ {2}(\/\S*):\s*$/)?.[1] ?? alamat;
      const metode = baris.match(/^ {4}(get|post|put|patch|delete):\s*$/)?.[1];
      return metode ? [`${metode.toUpperCase()} ${alamat}`] : [];
    })
    .sort();
}

describe("docs/api/openapi.yaml", () => {
  it("memuat operasi yang sama persis dengan handler di app/api", () => {
    expect(operasiDiKode().length).toBeGreaterThan(0);
    expect(operasiDiSpesifikasi()).toEqual(operasiDiKode());
  });
});
