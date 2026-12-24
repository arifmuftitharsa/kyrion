import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRegulationBySlug } from "@/lib/data/regulations";
import { wajibMasuk } from "@/lib/sesi";
import type { Version } from "@/lib/types";
import HalamanRegulasi, { generateMetadata } from "./page";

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

const params = Promise.resolve({ slug: "aturan-contoh" });
const searchParams = Promise.resolve({ dari: "v1", ke: "v2" });

const buka = async (role: "ADMIN" | "SIVITAS", versions: Version[]) => {
  vi.mocked(wajibMasuk).mockResolvedValue({ userId: "u1", role } as never);
  vi.mocked(getRegulationBySlug).mockResolvedValue({
    slug: "aturan-contoh",
    name: "Aturan Contoh",
    category: "Akademik",
    description: null,
    versions,
  });
  return renderToStaticMarkup(await HalamanRegulasi({ params, searchParams }));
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
    expect(html).toContain('href="/admin/regulasi/aturan-contoh/versi"');
    expect(html).not.toContain("Menemukan PDF yang mencurigakan?");
  });

  it("Sivitas tidak mendapat keduanya, walau parameter dari dan ke diisi (F-02 butir 3, F-04 butir 3)", async () => {
    const html = await buka("SIVITAS", DUA_VERSI);
    expect(html).toContain("Versi v1");
    expect(html).not.toContain("BANDING-VERSI");
    expect(html).not.toContain("/admin/");
    expect(html).toContain("Menemukan PDF yang mencurigakan? Tanyakan ke Admin Akademik.");
  });

  it('regulasi tanpa versi menampilkan "Belum ada versi" (F-02 butir 2)', async () => {
    const html = await buka("SIVITAS", []);
    expect(html).toMatch(/<h2[^>]*>Belum ada versi<\/h2>/);
    expect(html).not.toContain("Riwayat versi");
  });

  it("nama regulasi menjadi judul tab, dan hanya dibaca untuk yang sudah masuk", async () => {
    await buka("SIVITAS", []);
    expect(await generateMetadata({ params, searchParams })).toEqual({ title: "Aturan Contoh | Kyrion" });

    vi.mocked(getRegulationBySlug).mockClear();
    vi.mocked(wajibMasuk).mockRejectedValue(new Error("dialihkan ke /masuk"));
    await expect(generateMetadata({ params, searchParams })).rejects.toThrow("dialihkan ke /masuk");
    expect(getRegulationBySlug).not.toHaveBeenCalled();
  });
});
