import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { GalatKonfigurasiAsisten, muatKonfigurasiAsisten } from "./konfigurasi";

const TOKEN = "t".repeat(32);
const URL_AI = "http://ai:8000/";
const folder = mkdtempSync(join(tmpdir(), "kyrion-asisten-"));
const berkas = join(folder, "token");
writeFileSync(berkas, `${TOKEN}\n`);
afterAll(() => rmSync(folder, { recursive: true, force: true }));

function pesanGalat(env: Record<string, string>): string {
  try {
    muatKonfigurasiAsisten(env);
  } catch (galat) {
    expect(galat).toBeInstanceOf(GalatKonfigurasiAsisten);
    return (galat as Error).message;
  }
  throw new Error("seharusnya gagal");
}

describe("muatKonfigurasiAsisten", () => {
  it("menerima token langsung atau dari berkas", () => {
    const harapan = { urlTanya: "http://ai:8000/v1/tanya", token: TOKEN };
    expect(muatKonfigurasiAsisten({ KYRION_AI_URL: URL_AI, KYRION_AI_TOKEN: TOKEN })).toEqual(harapan);
    expect(muatKonfigurasiAsisten({ KYRION_AI_URL: URL_AI, KYRION_AI_TOKEN_FILE: berkas })).toEqual(harapan);
  });

  it.each([
    ["ganda", { KYRION_AI_TOKEN: TOKEN, KYRION_AI_TOKEN_FILE: berkas }],
    ["kosong", {}],
    ["pendek", { KYRION_AI_TOKEN: "r".repeat(31) }],
    ["berkas hilang", { KYRION_AI_TOKEN_FILE: join(folder, "tidak-ada") }],
  ])("menolak token %s tanpa memuat nilai", (_nama, tambahan: Record<string, string>) => {
    const pesan = pesanGalat({ KYRION_AI_URL: URL_AI, ...tambahan });
    expect(pesan).toContain("KYRION_AI_TOKEN");
    for (const nilai of Object.values(tambahan)) expect(pesan).not.toContain(nilai);
  });

  it.each(["", "bukan url", "ftp://ai", "ai:8000"])("menolak KYRION_AI_URL %j", (url) => {
    expect(pesanGalat({ KYRION_AI_URL: url, KYRION_AI_TOKEN: TOKEN })).toContain("KYRION_AI_URL");
  });
});
