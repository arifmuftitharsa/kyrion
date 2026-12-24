import { notFound } from "next/navigation";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cariPercakapanMilik, daftarPesan } from "@/lib/data/percakapan";
import { wajibMasuk } from "@/lib/sesi";
import HalamanPercakapan, { generateMetadata } from "./page";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/tanya/x",
  unstable_rethrow: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
}));
vi.mock("@/lib/sesi", () => ({
  wajibMasuk: vi.fn(async () => ({ userId: "u1", sesiId: "s", email: "a@x.id", role: "SIVITAS" })),
}));
vi.mock("@/lib/data/percakapan", () => ({ cariPercakapanMilik: vi.fn(), daftarPesan: vi.fn() }));
vi.mock("@/app/tanya/actions", () => ({ tanya: vi.fn(), hapusPercakapanSaya: vi.fn() }));

const ID = "0198a3a0-0000-7000-8000-000000000001";
const props = (id: string) => ({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) });
const buka = (id: string) => HalamanPercakapan(props(id));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("halaman /tanya/[id]", () => {
  // cariPercakapanMilik mengembalikan null untuk keduanya (where diuji di lib/data/percakapan.test.ts).
  it.each(["bukan pemilik", "terhapus"])("%s: notFound tanpa membaca pesan", async () => {
    vi.mocked(cariPercakapanMilik).mockResolvedValue(null);
    await expect(buka(ID)).rejects.toThrow("NOT_FOUND");
    expect(cariPercakapanMilik).toHaveBeenCalledWith("u1", ID);
    expect(daftarPesan).not.toHaveBeenCalled();
  });

  it("id bukan UUID: notFound tanpa menyentuh data", async () => {
    await expect(buka("abc")).rejects.toThrow("NOT_FOUND");
    expect(cariPercakapanMilik).not.toHaveBeenCalled();
  });

  it("pemilik: pesan dirender dan sitasi tidak memuat kutipan, chunk_id, atau halaman", async () => {
    vi.mocked(cariPercakapanMilik).mockResolvedValue({ id: ID, title: "Syarat cuti" });
    vi.mocked(daftarPesan).mockResolvedValue([
      {
        id: "m1",
        role: "ASISTEN",
        responseType: "JAWABAN",
        content: "isi jawaban",
        citations: [{ regulasi: "R", versi: "1", heading: "H", kutipan: "rahasia", chunk_id: "c", page_start: 7 }],
      },
    ]);

    const halaman = await buka(ID);
    const html = renderToStaticMarkup(halaman);

    expect(daftarPesan).toHaveBeenCalledWith("u1", ID);
    expect(html).toMatch(/<h1[^>]*>Syarat cuti<\/h1>/);
    expect(html).toContain("isi jawaban");
    expect(html).toContain("Dapat dibaca Admin.");
    // Diperiksa juga di data yang dikirim ke peramban, bukan hanya di yang terlihat.
    for (const isi of [html, JSON.stringify(halaman)]) {
      for (const bocor of ["rahasia", "chunk_id", "page_start", "kutipan"]) expect(isi).not.toContain(bocor);
    }
    expect(notFound).not.toHaveBeenCalled();
  });

  it("judul tab memakai judul percakapan", async () => {
    vi.mocked(cariPercakapanMilik).mockResolvedValue({ id: ID, title: "Syarat cuti" });
    expect(await generateMetadata(props(ID))).toEqual({ title: "Syarat cuti | Kyrion" });
  });

  // generateMetadata berjalan terpisah dari halaman, jadi penjagaannya dibuktikan sendiri.
  it("judul tab tidak membocorkan percakapan: anonim dialihkan, bukan pemilik 404", async () => {
    vi.mocked(cariPercakapanMilik).mockResolvedValue(null);
    await expect(generateMetadata(props(ID))).rejects.toThrow("NOT_FOUND");
    expect(cariPercakapanMilik).toHaveBeenCalledWith("u1", ID);

    vi.mocked(cariPercakapanMilik).mockClear();
    vi.mocked(wajibMasuk).mockRejectedValueOnce(new Error("REDIRECT:/masuk"));
    await expect(generateMetadata(props(ID))).rejects.toThrow("REDIRECT:/masuk");
    expect(cariPercakapanMilik).not.toHaveBeenCalled();
  });
});
