import { revalidateTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TAG_KATEGORI, invalidasiKategori } from "./kategori";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));

beforeEach(() => {
  vi.resetAllMocks();
});

describe("invalidasiKategori", () => {
  it("membuang cache bertag kategori tanpa masa basi", () => {
    invalidasiKategori();
    expect(TAG_KATEGORI).toBe("kategori");
    expect(revalidateTag).toHaveBeenCalledTimes(1);
    expect(revalidateTag).toHaveBeenCalledWith("kategori", { expire: 0 });
  });
});
