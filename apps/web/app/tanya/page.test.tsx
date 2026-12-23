import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { daftarPercakapanMilik } from "@/lib/data/percakapan";
import { wajibMasuk } from "@/lib/sesi";
import HalamanTanya from "./page";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/sesi", () => ({ wajibMasuk: vi.fn() }));
vi.mock("@/lib/data/percakapan", () => ({ daftarPercakapanMilik: vi.fn() }));
vi.mock("./actions", () => ({ tanya: vi.fn(), hapusPercakapanSaya: vi.fn() }));

const ID = "0198a3a0-0000-7000-8000-000000000001";
const render = async () => renderToStaticMarkup(await HalamanTanya());
const pemberitahuan = (html: string) => [
  html.split("Admin dapat membaca percakapan Anda").length - 1,
  html.split("hanya menyembunyikannya dari sisi Anda").length - 1,
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(wajibMasuk).mockResolvedValue({ userId: "u1", sesiId: "s", email: "a@x.id", role: "SIVITAS" });
  vi.mocked(daftarPercakapanMilik).mockResolvedValue([]);
});

describe("halaman /tanya", () => {
  it("anonim dialihkan tanpa membaca percakapan", async () => {
    vi.mocked(wajibMasuk).mockRejectedValue(new Error("REDIRECT:/masuk"));
    await expect(HalamanTanya()).rejects.toThrow("REDIRECT:/masuk");
    expect(daftarPercakapanMilik).not.toHaveBeenCalled();
  });

  it("daftar kosong: pemberitahuan tetap ada di formulir tanya", async () => {
    const html = await render();
    expect(daftarPercakapanMilik).toHaveBeenCalledWith("u1");
    expect(html).toContain("Percakapan saya");
    expect(html).toContain("Belum ada percakapan.");
    expect(pemberitahuan(html)).toEqual([1, 1]);
  });

  it("contoh pertanyaan tampil dan ikut menjelaskan kotak input", async () => {
    const html = await render();
    expect(html).toMatch(/<p id="contoh-pertanyaan"[^>]*>Contoh: Berapa SKS maksimal kalau IPS 3,10\?<\/p>/);
    expect(html).toMatch(/<textarea[^>]* aria-describedby="[^"]*\bcontoh-pertanyaan\b/);
  });

  it("tiap percakapan tertaut, punya tombol hapus, dan pemberitahuan di konfirmasinya", async () => {
    vi.mocked(daftarPercakapanMilik).mockResolvedValue([
      { id: ID, title: "Batas SKS", updatedAt: new Date("2026-12-20T03:00:00Z") },
    ]);
    const html = await render();
    expect(html).toContain(`href="/tanya/${ID}"`);
    expect(html).toContain("Ya, hapus &quot;Batas SKS&quot;");
    expect(pemberitahuan(html)).toEqual([2, 2]);
  });
});
