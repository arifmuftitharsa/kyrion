import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRegulationBySlug } from "@/lib/data/regulations";
import { wajibMasuk } from "@/lib/sesi";
import type { Version } from "@/lib/types";
import HalamanRegulasi from "./page";

vi.mock("@/lib/sesi", () => ({ wajibMasuk: vi.fn() }));
vi.mock("@/lib/data/regulations", () => ({ getRegulationBySlug: vi.fn() }));
// Komponen async tidak bisa dirender renderToStaticMarkup; isinya diuji di BandingVersi.test.tsx.
vi.mock("@/components/BandingVersi", () => ({ default: () => "BANDING-VERSI" }));

const versi = (id: string, effectiveDate: string): Version => ({
  id,
  versionNumber: id,
  effectiveDate,
  status: "SAH",
  fileSize: 100,
});

const buka = async (role: "ADMIN" | "SIVITAS", versions: Version[]) => {
  vi.mocked(wajibMasuk).mockResolvedValue({ userId: "u1", role } as never);
  vi.mocked(getRegulationBySlug).mockResolvedValue({
    slug: "aturan-contoh",
    name: "Aturan Contoh",
    category: "Akademik",
    description: null,
    versions,
  });
  return renderToStaticMarkup(
    await HalamanRegulasi({
      params: Promise.resolve({ slug: "aturan-contoh" }),
      searchParams: Promise.resolve({ dari: "v1", ke: "v2" }),
    }),
  );
};
const DUA_VERSI = [versi("v1", "2025-01-01"), versi("v2", "2026-01-01")];

beforeEach(() => {
  vi.clearAllMocks();
});

describe("halaman detail regulasi", () => {
  it("Admin melihat perbandingan versi dan tautan unduh", async () => {
    const html = await buka("ADMIN", DUA_VERSI);
    expect(html).toContain("BANDING-VERSI");
    expect(html).toContain("/admin/regulasi/aturan-contoh/versi/v1/berkas");
  });

  it("Sivitas tidak mendapat keduanya, walau parameter dari dan ke diisi (F-02 butir 3, F-04 butir 3)", async () => {
    const html = await buka("SIVITAS", DUA_VERSI);
    expect(html).toContain("Versi v1");
    expect(html).not.toContain("BANDING-VERSI");
    expect(html).not.toContain("/berkas");
  });

  it('regulasi tanpa versi menampilkan "Belum ada versi" (F-02 butir 2)', async () => {
    expect(await buka("SIVITAS", [])).toContain("Belum ada versi.");
  });
});
