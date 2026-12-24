import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicCategories } from "@/lib/data/categories";
import { getRegulationsByCategory } from "@/lib/data/regulations";
import HalamanDaftar from "./page";

vi.mock("@/lib/sesi", () => ({ wajibMasuk: vi.fn(async () => ({ userId: "u1", role: "SIVITAS" })) }));
vi.mock("@/lib/data/categories", () => ({ getPublicCategories: vi.fn() }));
vi.mock("@/lib/data/regulations", () => ({ getRegulationsByCategory: vi.fn() }));

const buka = async (kategori?: string | string[]) =>
  renderToStaticMarkup(await HalamanDaftar({ searchParams: Promise.resolve({ kategori }) }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-01T03:00:00Z"));
  vi.mocked(getPublicCategories).mockResolvedValue([{ slug: "akademik", name: "Akademik" }] as never);
  vi.mocked(getRegulationsByCategory).mockResolvedValue([
    {
      slug: "aturan-contoh",
      name: "Aturan Contoh",
      category: "Akademik",
      description: null,
      versions: [
        { id: "v2", versionNumber: "2.0", effectiveDate: "2026-02-03", status: "SAH", fileSize: 1 },
        { id: "v1", versionNumber: "1.0", effectiveDate: "2025-01-01", status: "DIGANTIKAN", fileSize: 1 },
      ],
    },
  ]);
});
afterEach(() => vi.useRealTimers());

describe("halaman daftar regulasi (F-01)", () => {
  it("memuat nama, kategori, nomor versi berlaku, dan tanggal mulai berlakunya", async () => {
    const kartu = (await buka()).match(/<article.*<\/article>/)?.[0];
    for (const isi of ["Aturan Contoh", "Akademik", "Versi berlaku hari ini 2.0", 'dateTime="2026-02-03"']) {
      expect(kartu).toContain(isi);
    }
    expect(kartu).not.toContain("2025-01-01");
  });

  it("kategori di URL menyaring daftar; nilai yang tidak dikenal atau ganda diabaikan", async () => {
    await buka("akademik");
    await buka("tidak-ada");
    await buka(["akademik", "akademik"]);
    expect(vi.mocked(getRegulationsByCategory).mock.calls).toEqual([["akademik"], [undefined], [undefined]]);
  });
});
