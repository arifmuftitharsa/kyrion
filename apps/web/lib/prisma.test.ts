import { afterEach, describe, expect, it, vi } from "vitest";
import { getPrisma } from "./prisma";

vi.mock("server-only", () => ({}));

describe("getPrisma", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("query yang gagal dilempar ke pemanggil dan tidak dicetak sendiri oleh Prisma", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://uji:uji@127.0.0.1:1/tidak-ada");
    const catatan = (["error", "warn", "log"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));

    await expect(getPrisma().category.findMany()).rejects.toMatchObject({ code: "P1001" });
    expect(catatan.flatMap((c) => c.mock.calls)).toEqual([]);
  });
});
