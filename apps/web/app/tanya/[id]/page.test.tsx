import { notFound } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cariPercakapanMilik, daftarPesan } from "@/lib/data/percakapan";
import HalamanPercakapan from "./page";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
}));
vi.mock("@/lib/sesi", () => ({
  wajibMasuk: vi.fn(async () => ({ userId: "u1", sesiId: "s", email: "a@x.id", role: "SIVITAS" })),
}));
vi.mock("@/lib/data/percakapan", () => ({ cariPercakapanMilik: vi.fn(), daftarPesan: vi.fn() }));
vi.mock("@/components/FormTanya", () => ({ default: () => null }));

const ID = "0198a3a0-0000-7000-8000-000000000001";
const buka = (id: string) => HalamanPercakapan({ params: Promise.resolve({ id }) });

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
    vi.mocked(cariPercakapanMilik).mockResolvedValue({ id: ID, title: "t" });
    vi.mocked(daftarPesan).mockResolvedValue([
      {
        id: "m1",
        role: "ASISTEN",
        responseType: "JAWABAN",
        content: "isi jawaban",
        citations: [{ regulasi: "R", versi: "1", heading: "H", kutipan: "rahasia", chunk_id: "c", page_start: 7 }],
      },
    ]);

    const hasil = JSON.stringify(await buka(ID));

    expect(daftarPesan).toHaveBeenCalledWith("u1", ID);
    expect(hasil).toContain("isi jawaban");
    for (const bocor of ["rahasia", "chunk_id", "page_start", "kutipan"]) expect(hasil).not.toContain(bocor);
    expect(notFound).not.toHaveBeenCalled();
  });
});
