import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { getPublicVersionsForComparison } from "@/lib/data/changes";
import BandingVersi from "./BandingVersi";

vi.mock("@/lib/data/changes", () => ({ getPublicVersionsForComparison: vi.fn() }));

const V1 = "0198a3a0-0000-7000-8000-000000000001";
const V2 = "0198a3a0-0000-7000-8000-000000000002";
const versi = (id: string, versionNumber: string, effectiveDate: string) => ({
  id,
  versionNumber,
  effectiveDate,
  status: "SAH" as const,
});

const UBAH = { id: "c1", description: "Batas SKS naik", source: "CHANGELOG" as const, page: 12 };

const banding = async (dari: string, ke: string, perubahan = [UBAH]) => {
  vi.mocked(getPublicVersionsForComparison).mockResolvedValue([
    { ...versi(V1, "1.0", "2025-01-01"), perubahan: [] },
    { ...versi(V2, "2.0", "2026-01-01"), perubahan },
  ]);
  return renderToStaticMarkup(await BandingVersi({ slug: "aturan-contoh", versions: [], dari, ke }));
};

describe("BandingVersi (F-04)", () => {
  it("daftar perubahan tampil beserta sumber dan halamannya", async () => {
    const html = await banding(V1, V2);
    expect(html).toContain("Batas SKS naik");
    expect(html).toContain("Changelog, hlm. 12");
  });

  it("urutan yang terbalik dibetulkan dan diberitahukan", async () => {
    const html = await banding(V2, V1);
    expect(html).toContain("Urutan dibalik: ditampilkan dari versi lama ke versi baru.");
    expect(html).toContain("Batas SKS naik");
  });

  it("tanpa perubahan tercatat, cukup satu keterangan", async () => {
    const html = await banding(V1, V2, []);
    expect(html).toContain("Tidak ada perubahan tercatat di antara kedua versi ini.");
    expect(html).not.toContain("Versi 2.0");
  });

  it("versi yang sama ditolak dengan pesan jelas", async () => {
    expect(await banding(V1, V1)).toMatch(/role="alert".*Pilih dua versi yang berbeda untuk dibandingkan\./);
  });
});
