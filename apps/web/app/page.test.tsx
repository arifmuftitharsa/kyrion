import { prerender } from "react-dom/static";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicCategories } from "@/lib/data/categories";
import { getRegulationsByCategory } from "@/lib/data/regulations";
import type { Version } from "@/lib/types";
import HalamanDaftar from "./page";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/lib/sesi", () => ({ wajibMasuk: vi.fn(async () => ({ userId: "u1", role: "SIVITAS" })) }));
vi.mock("@/lib/data/categories", () => ({ getPublicCategories: vi.fn() }));
vi.mock("@/lib/data/regulations", () => ({ getRegulationsByCategory: vi.fn() }));

type Parameter = Record<string, string | string[]>;

// prerender menunggu isi Suspense selesai; penanda "<!-- -->" di antara potongan teks dibuang.
const buka = async (parameter: Parameter = {}) => {
  const halaman = await HalamanDaftar({ params: Promise.resolve({}), searchParams: Promise.resolve(parameter) });
  const { prelude } = await prerender(halaman);
  return (await new Response(prelude).text()).replaceAll("<!-- -->", "");
};

const regulasi = (name: string, versions: Version[]) => ({
  slug: name.toLowerCase().replaceAll(" ", "-"),
  name,
  category: "Akademik",
  description: null,
  versions,
});
const versi = (versionNumber: string, effectiveDate: string): Version => ({
  id: versionNumber,
  versionNumber,
  effectiveDate,
  status: "SAH",
  fileSize: 1,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-01T03:00:00Z"));
  vi.mocked(getPublicCategories).mockResolvedValue([{ slug: "akademik", name: "Akademik" }]);
  vi.mocked(getRegulationsByCategory).mockResolvedValue([
    regulasi("Prosedur Cuti", [versi("2.0", "2026-02-03"), versi("1.0", "2025-01-01")]),
    regulasi("Tugas Akhir", [versi("3.0", "2027-01-01")]),
    regulasi("Tata Tertib", []),
  ]);
});
afterEach(() => vi.useRealTimers());

describe("halaman daftar regulasi (F-01)", () => {
  it("memuat nama, kategori, nomor versi berlaku, dan tanggal mulai berlakunya", async () => {
    const [cuti, tugasAkhir, tataTertib] = (await buka()).match(/<article.*?<\/article>/g)!;
    for (const isi of ["Prosedur Cuti", "Akademik", "Versi 2.0", 'dateTime="2026-02-03"']) {
      expect(cuti).toContain(isi);
    }
    expect(cuti).not.toContain("2025-01-01");
    expect(tugasAkhir).toContain("Belum ada versi berlaku hari ini");
    expect(tataTertib).toContain("Belum ada versi<");
  });

  it("kategori di alamat menyaring daftar; nilai yang tidak dikenal atau ganda diabaikan", async () => {
    await buka({ kategori: "akademik" });
    await buka({ kategori: "tidak-ada" });
    await buka({ kategori: ["akademik", "akademik"] });
    expect(vi.mocked(getRegulationsByCategory).mock.calls).toEqual([["akademik"], [undefined], [undefined]]);
  });

  it("kata di alamat menyaring menurut nama dan tetap tertulis di kotak cari", async () => {
    const html = await buka({ cari: "cuti" });
    expect(html.match(/<article/g)).toHaveLength(1);
    expect(html).toContain("1 regulasi");
    expect(html).toContain('value="cuti"');
  });

  it("tanpa hasil, tersedia tautan untuk menghapus saringan", async () => {
    const html = await buka({ cari: "parkir" });
    expect(html).toContain("0 regulasi");
    expect(html).toContain("Tidak ada yang cocok");
    expect(html).toMatch(/<a [^>]*href="\/"[^>]*>Clear filters<\/a>/);
  });

  it("belum ada regulasi sama sekali: kotak cari tidak ditampilkan", async () => {
    vi.mocked(getPublicCategories).mockResolvedValue([]);
    vi.mocked(getRegulationsByCategory).mockResolvedValue([]);
    const html = await buka();
    expect(html).toContain("Belum ada regulasi");
    expect(html).not.toContain('role="search"');
  });
});
