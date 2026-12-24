import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RiwayatPercakapan from "./RiwayatPercakapan";

const alamat = vi.hoisted(() => ({ jalur: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => alamat.jalur }));
vi.mock("@/app/tanya/actions", () => ({ hapusPercakapanSaya: vi.fn() }));

const HARI_MS = 86_400_000;
const percakapan = (id: string, title: string | null, umurHari: number) => ({
  id,
  title,
  updatedAt: new Date(Date.now() - umurHari * HARI_MS),
});
const DAFTAR = [percakapan("a", "Syarat cuti akademik", 0), percakapan("b", null, 1), percakapan("c", "Jam malam", 90)];

const tampil = (daftar = DAFTAR) => renderToStaticMarkup(<RiwayatPercakapan daftar={daftar} />);

beforeEach(() => {
  alamat.jalur = "/";
});

describe("RiwayatPercakapan (F-43)", () => {
  it("tiap percakapan tertaut di bawah kelompok waktunya", () => {
    const html = tampil();
    expect(html.match(/>(Today|Yesterday|Older)</g)).toEqual([">Today<", ">Yesterday<", ">Older<"]);
    expect(html).toMatch(/<a [^>]*href="\/tanya\/a"[^>]*><span[^>]*>Syarat cuti akademik<\/span>/);
    expect(html).toMatch(/<a [^>]*href="\/tanya\/b"[^>]*><span[^>]*>Tanpa judul<\/span>/);
  });

  it("menu tiap baris menyebut percakapannya, jadi tidak ada tombol bernama sama", () => {
    const html = tampil();
    expect(html).toContain('aria-label="Options for Syarat cuti akademik"');
    expect(html).toContain('aria-label="Options for Jam malam"');
  });

  it("hanya percakapan yang sedang terbuka yang ditandai", () => {
    expect(tampil()).not.toContain("aria-current");
    alamat.jalur = "/tanya/c";
    expect(tampil().match(/<a [^>]*aria-current="page"[^>]*>/g)).toEqual([expect.stringContaining('href="/tanya/c"')]);
  });

  it("belum ada percakapan: dikatakan apa adanya", () => {
    expect(tampil([])).toContain("Belum ada percakapan");
  });
});
