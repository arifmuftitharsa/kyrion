import { afterEach, describe, expect, it, vi } from "vitest";
import { getPrisma } from "@/lib/prisma";
import { GET } from "./route";

vi.mock("@/lib/prisma", () => ({ getPrisma: vi.fn() }));
const prismaMock = vi.mocked(getPrisma);

function basisData(query: () => Promise<unknown>) {
  prismaMock.mockReturnValue({ $queryRaw: query } as unknown as ReturnType<typeof getPrisma>);
}

describe("GET /api/health", () => {
  afterEach(() => vi.restoreAllMocks());

  it("200 dan status ok saat basis data menjawab, tanpa cache", async () => {
    basisData(() => Promise.resolve([{ "?column?": 1 }]));

    const jawaban = await GET();

    expect(jawaban.status).toBe(200);
    expect(await jawaban.json()).toEqual({ status: "ok" });
    expect(jawaban.headers.get("cache-control")).toBe("no-store");
  });

  it("503 saat basis data tidak terjangkau, tanpa rincian galat di jawaban maupun log", async () => {
    const catatan = vi.spyOn(console, "error").mockImplementation(() => {});
    basisData(() => Promise.reject(new Error("password authentication failed for user contoh")));

    const jawaban = await GET();

    expect(jawaban.status).toBe(503);
    expect(await jawaban.text()).toBe('{"status":"unavailable"}');
    expect(catatan.mock.calls).toEqual([["Basis data tidak menjawab:", "Error"]]);
  });
});
