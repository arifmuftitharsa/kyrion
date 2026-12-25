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

  it.each([
    [400, "bukan JSON", "bukan-json"],
    [400, "body terlalu besar", JSON.stringify({ ...sah, isi: "a".repeat(3000) })],
    [422, "kolom yang tidak dikenal", JSON.stringify({ ...sah, email: "orang@contoh.test" })],
    [422, "nama tidak dikenal", JSON.stringify({ ...sah, name: "FID" })],
    [422, "nilai negatif", JSON.stringify({ ...sah, value: -1 })],
    [422, "rating tidak dikenal", JSON.stringify({ ...sah, rating: "bagus" })],
    [422, "id terlalu panjang", JSON.stringify({ ...sah, id: "a".repeat(101) })],
    [422, "halaman tanpa garis miring", JSON.stringify({ ...sah, halaman: "masuk" })],
  ])("%i dan tanpa log: %s", async (status, _nama, body) => {
    const res = await kirim(body);
    expect(res.status).toBe(status);
    expect(res.headers.get("content-type")).toBe("application/problem+json");
    expect(catat).not.toHaveBeenCalled();
  });

  it.each([null, "https://situs-lain.test"])("403 bila Origin %s", async (origin) => {
    const res = await kirim(JSON.stringify(sah), origin);
    expect(res.status).toBe(403);
    expect(catat).not.toHaveBeenCalled();
  });
});
