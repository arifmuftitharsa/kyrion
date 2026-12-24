import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { daftarSesiAktif } from "@/lib/data/sesi";
import { wajibMasuk } from "@/lib/sesi";
import HalamanSesi from "./page";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/sesi", () => ({ wajibMasuk: vi.fn() }));
vi.mock("@/lib/data/sesi", () => ({ daftarSesiAktif: vi.fn() }));
vi.mock("@/app/masuk/actions", () => ({ keluar: vi.fn() }));
vi.mock("./actions", () => ({ cabutSesiSaya: vi.fn() }));

const sesi = (id: string, mulai: string) => ({
  id,
  createdAt: new Date(mulai),
  expiresAt: new Date("2026-12-31T01:12:00Z"),
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(wajibMasuk).mockResolvedValue({ userId: "u1", sesiId: "ini", email: "a@x.id", role: "SIVITAS" });
  vi.mocked(daftarSesiAktif).mockResolvedValue([
    sesi("ini", "2026-12-24T01:12:00Z"),
    sesi("lain", "2026-12-23T12:40:00Z"),
  ]);
});

describe("halaman /akun/sesi", () => {
  it("anonim dialihkan tanpa membaca daftar sesi", async () => {
    vi.mocked(wajibMasuk).mockRejectedValue(new Error("REDIRECT:/masuk"));
    await expect(HalamanSesi()).rejects.toThrow("REDIRECT:/masuk");
    expect(daftarSesiAktif).not.toHaveBeenCalled();
  });

  it("sesi ini ditandai dan ditutup lewat Sign out; sesi lain lewat End session yang menyebut waktunya", async () => {
    const html = renderToStaticMarkup(await HalamanSesi());
    expect(html).toMatch(/<h1 lang="en"[^>]*>Active sessions<\/h1>/);
    expect(html).toContain("24 Des 2026, 08.12");
    expect(html.match(/Sesi ini/g)).toHaveLength(1);
    expect(html.match(/>Sign out</g)).toHaveLength(1);
    expect(html.match(/>End session</g)).toHaveLength(1);
    expect(html).toContain('aria-label="End session 23 Des 2026, 19.40"');
  });
});
