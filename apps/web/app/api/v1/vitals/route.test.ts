import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const ORIGIN = "http://localhost:3000";
const sah = { name: "LCP", value: 644.2, rating: "good", id: "v4-1", halaman: "/" };

function kirim(body: string, origin: string | null = ORIGIN) {
  const headers: Record<string, string> = origin ? { origin } : {};
  return POST(new Request(`${ORIGIN}/api/v1/vitals`, { method: "POST", body, headers }));
}

describe("POST /api/v1/vitals", () => {
  const catat = vi.fn();

  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", ORIGIN);
    vi.stubEnv("BETTER_AUTH_SECRET", "rahasia-uji-yang-panjangnya-minimal-32-karakter");
    vi.spyOn(console, "log").mockImplementation(catat);
    catat.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("204 dan satu baris log JSON, tanpa sesi", async () => {
    const res = await kirim(JSON.stringify(sah));
    expect(res.status).toBe(204);
    expect(catat).toHaveBeenCalledTimes(1);
    const baris = JSON.parse(catat.mock.calls[0][0]);
    expect(baris).toEqual({ jenis: "web-vital", waktu: expect.any(String), ...sah });
  });

  it("kolom tambahan tidak ikut tercatat", async () => {
    await kirim(JSON.stringify({ ...sah, email: "orang@contoh.test" }));
    expect(catat.mock.calls[0][0]).not.toContain("orang@contoh.test");
  });

  it.each([
    ["bukan JSON", "bukan-json"],
    ["nama tidak dikenal", JSON.stringify({ ...sah, name: "FID" })],
    ["nilai negatif", JSON.stringify({ ...sah, value: -1 })],
    ["rating tidak dikenal", JSON.stringify({ ...sah, rating: "bagus" })],
    ["id terlalu panjang", JSON.stringify({ ...sah, id: "a".repeat(101) })],
    ["halaman tanpa garis miring", JSON.stringify({ ...sah, halaman: "masuk" })],
    ["body terlalu besar", JSON.stringify({ ...sah, isi: "a".repeat(3000) })],
  ])("400 dan tanpa log: %s", async (_nama, body) => {
    const res = await kirim(body);
    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toBe("application/problem+json");
    expect(catat).not.toHaveBeenCalled();
  });

  it.each([null, "https://situs-lain.test"])("403 bila Origin %s", async (origin) => {
    const res = await kirim(JSON.stringify(sah), origin);
    expect(res.status).toBe(403);
    expect(catat).not.toHaveBeenCalled();
  });
});
