import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { daftarPercakapanMilik } from "@/lib/data/percakapan";
import { bacaSesi } from "@/lib/sesi";
import RootLayout from "./layout";

vi.mock("server-only", () => ({}));
vi.mock("next/font/google", () => ({ Geist: () => ({ variable: "" }), Geist_Mono: () => ({ variable: "" }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", unstable_rethrow: vi.fn() }));
vi.mock("@/app/masuk/actions", () => ({ keluar: vi.fn() }));
vi.mock("@/app/tanya/actions", () => ({ hapusPercakapanSaya: vi.fn() }));
vi.mock("@/lib/data/percakapan", () => ({ daftarPercakapanMilik: vi.fn() }));
vi.mock("@/lib/sesi", () => ({ bacaSesi: vi.fn() }));

const SESI = { userId: "u1", sesiId: "s1", email: "a@kampus.ac.id", role: "SIVITAS" } as const;

const tampil = async () =>
  renderToStaticMarkup(await RootLayout({ params: Promise.resolve({}), children: <p>isi halaman</p> }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(daftarPercakapanMilik).mockResolvedValue([]);
});

describe("RootLayout", () => {
  it("sudah masuk: menu tampil di sekitar isi", async () => {
    vi.mocked(bacaSesi).mockResolvedValue(SESI);
    expect(await tampil()).toContain('aria-label="Main"');
  });

  it("riwayat yang ditampilkan milik pengguna di sesi itu (F-22)", async () => {
    vi.mocked(bacaSesi).mockResolvedValue(SESI);
    vi.mocked(daftarPercakapanMilik).mockResolvedValue([{ id: "p1", title: "Cuti akademik", updatedAt: new Date() }]);
    expect(await tampil()).toContain('href="/tanya/p1"');
    expect(vi.mocked(daftarPercakapanMilik).mock.calls).toEqual([["u1"]]);
  });

  it("belum masuk: isi saja", async () => {
    vi.mocked(bacaSesi).mockResolvedValue(null);
    const html = await tampil();
    expect(html).toContain("isi halaman");
    expect(html).not.toContain('aria-label="Main"');
    expect(daftarPercakapanMilik).not.toHaveBeenCalled();
  });

  // error.tsx tidak menangkap galat layout akar: tanpa ini yang tampil halaman galat bawaan Next.
  it.each([
    ["sesi", bacaSesi],
    ["riwayat", daftarPercakapanMilik],
  ])("%s gagal dibaca: isi tetap dirender supaya galatnya ditangani error.tsx", async (_nama, pembaca) => {
    vi.mocked(bacaSesi).mockResolvedValue(SESI);
    vi.mocked(pembaca).mockRejectedValue(new Error("basis data mati"));
    const html = await tampil();
    expect(html).toContain("isi halaman");
    expect(html).not.toContain('aria-label="Main"');
  });
});
