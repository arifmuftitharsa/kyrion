import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { wajibMasuk } from "@/lib/sesi";
import HalamanTanya from "./page";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ usePathname: () => "/tanya", unstable_rethrow: vi.fn() }));
vi.mock("@/lib/sesi", () => ({ wajibMasuk: vi.fn() }));
vi.mock("./actions", () => ({ tanya: vi.fn(), hapusPercakapanSaya: vi.fn() }));

const render = async () => renderToStaticMarkup(await HalamanTanya());

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(wajibMasuk).mockResolvedValue({ userId: "u1", sesiId: "s", email: "a@x.id", role: "SIVITAS" });
});

describe("halaman /tanya", () => {
  it("anonim dialihkan", async () => {
    vi.mocked(wajibMasuk).mockRejectedValue(new Error("REDIRECT:/masuk"));
    await expect(HalamanTanya()).rejects.toThrow("REDIRECT:/masuk");
  });

  // F-43, F-47, dan ketentuan Gemini tidak berbayar (ADR-0002): diketahui sebelum pertanyaan pertama dikirim.
  it("sebelum bertanya: ke mana pertanyaan dikirim, siapa yang bisa membaca, dan akibat menghapus", async () => {
    const html = await render();
    for (const isi of [
      "Gemini versi gratis",
      "dapat dibaca Admin",
      "juga setelah percakapan dihapus",
      "data pribadi",
    ]) {
      expect(html).toContain(isi);
    }
  });

  it("pemberitahuan itu ikut dibacakan saat kotak pertanyaan difokus", async () => {
    const html = await render();
    const id = html.match(/<textarea[^>]* aria-describedby="([^"]+)"/)?.[1];
    expect(html).toMatch(new RegExp(`<p id="${id}"[^>]*>Pertanyaan dikirim ke Gemini`));
  });

  it("contoh pertanyaan tampil sebagai tombol", async () => {
    expect((await render()).match(/<button[^>]*>(?:(?!<\/button>).)*\?<\/span><\/button>/g)).toHaveLength(3);
  });
});
