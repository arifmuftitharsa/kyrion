import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bacaSesi } from "@/lib/sesi";
import RootLayout from "./layout";

vi.mock("server-only", () => ({}));
vi.mock("next/font/google", () => ({ Geist: () => ({ variable: "" }), Geist_Mono: () => ({ variable: "" }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", unstable_rethrow: vi.fn() }));
vi.mock("@/app/masuk/actions", () => ({ keluar: vi.fn() }));
vi.mock("@/lib/sesi", () => ({ bacaSesi: vi.fn() }));

const tampil = async () =>
  renderToStaticMarkup(await RootLayout({ params: Promise.resolve({}), children: <p>isi halaman</p> }));

beforeEach(() => vi.clearAllMocks());

describe("RootLayout", () => {
  it("sudah masuk: menu tampil di sekitar isi", async () => {
    vi.mocked(bacaSesi).mockResolvedValue({ userId: "u1", sesiId: "s1", email: "a@kampus.ac.id", role: "SIVITAS" });
    expect(await tampil()).toContain('aria-label="Main"');
  });

  it("belum masuk: isi saja", async () => {
    vi.mocked(bacaSesi).mockResolvedValue(null);
    const html = await tampil();
    expect(html).toContain("isi halaman");
    expect(html).not.toContain('aria-label="Main"');
  });

  // error.tsx tidak menangkap galat layout akar: tanpa ini yang tampil halaman galat bawaan Next.
  it("sesi gagal dibaca: isi tetap dirender supaya galatnya ditangani error.tsx", async () => {
    vi.mocked(bacaSesi).mockRejectedValue(new Error("basis data mati"));
    const html = await tampil();
    expect(html).toContain("isi halaman");
    expect(html).not.toContain('aria-label="Main"');
  });
});
