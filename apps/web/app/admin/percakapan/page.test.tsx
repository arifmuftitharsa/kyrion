import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IsiPercakapan } from "@/components/FormBacaPercakapan";
import { adaPercakapanAdmin, bacaPercakapanAdmin, daftarPercakapanAdmin } from "@/lib/data/percakapan";
import { wajibAdmin } from "@/lib/sesi";
import HalamanBaca from "./[id]/page";
import HalamanDaftar from "./page";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
  unstable_rethrow: vi.fn(),
}));
vi.mock("@/lib/sesi", () => ({ wajibAdmin: vi.fn() }));
vi.mock("@/lib/data/percakapan", () => ({
  adaPercakapanAdmin: vi.fn(),
  bacaPercakapanAdmin: vi.fn(),
  daftarPercakapanAdmin: vi.fn(),
}));
vi.mock("@/app/admin/percakapan/actions", () => ({ bacaPercakapan: vi.fn(), hapusPercakapanAdmin: vi.fn() }));

const ID = "0198a3a0-0000-7000-8000-000000000001";
const baca = (id: string) => HalamanBaca({ params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(wajibAdmin).mockResolvedValue({ id: "admin-1", email: "a@contoh.invalid" });
});

describe("halaman Admin percakapan", () => {
  it.each(["REDIRECT:/masuk", "NOT_FOUND"])("penjaga melempar %s sebelum data dibaca", async (galat) => {
    vi.mocked(wajibAdmin).mockRejectedValue(new Error(galat));
    await expect(HalamanDaftar()).rejects.toThrow(galat);
    await expect(baca(ID)).rejects.toThrow(galat);
    expect(daftarPercakapanAdmin).not.toHaveBeenCalled();
    expect(adaPercakapanAdmin).not.toHaveBeenCalled();
  });

  it("daftar: judul tertaut, email pemilik, tanda dihapus pengguna hanya pada yang dihapus", async () => {
    const dasar = { updatedAt: new Date("2026-12-20T03:00:00Z"), owner: { email: "pemilik@contoh.invalid" } };
    vi.mocked(daftarPercakapanAdmin).mockResolvedValue([
      { ...dasar, id: ID, title: "Batas SKS", deletedByOwnerAt: new Date() },
      { ...dasar, id: "lain", title: "Cuti", deletedByOwnerAt: null },
    ]);

    const html = renderToStaticMarkup(await HalamanDaftar());

    expect(html).toContain(`href="/admin/percakapan/${ID}"`);
    expect(html).toContain('title="pemilik@contoh.invalid"');
    expect(html.match(/Dihapus pengguna/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Options for Batas SKS"');
  });

  it("GET baca: hanya form alasan, isi tidak dibaca", async () => {
    vi.mocked(adaPercakapanAdmin).mockResolvedValue(true);
    const html = renderToStaticMarkup(await baca(ID));
    expect(html).toContain('id="alasan"');
    expect(html).toContain('maxLength="300"');
    expect(bacaPercakapanAdmin).not.toHaveBeenCalled();
  });

  it("GET baca: id salah, tidak ada, atau dihapus Admin sama-sama 404", async () => {
    await expect(baca("abc")).rejects.toThrow("NOT_FOUND");
    expect(adaPercakapanAdmin).not.toHaveBeenCalled();
    vi.mocked(adaPercakapanAdmin).mockResolvedValue(false);
    await expect(baca(ID)).rejects.toThrow("NOT_FOUND");
  });

  it("isi dan sitasi dirender sebagai teks, bukan HTML; pesan pengguna tidak berlabel Anda", () => {
    const html = renderToStaticMarkup(
      <IsiPercakapan
        daftar={[
          { id: "1", role: "PENGGUNA", responseType: null, content: "<img src=x onerror=1>", sitasi: [] },
          {
            id: "2",
            role: "ASISTEN",
            responseType: "JAWABAN",
            content: "jawab",
            sitasi: [{ regulasi: "<script>x</script>", versi: "1", heading: null }],
          },
        ]}
      />,
    );
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Pengguna: ");
    expect(html).not.toContain("Anda: ");
  });
});
