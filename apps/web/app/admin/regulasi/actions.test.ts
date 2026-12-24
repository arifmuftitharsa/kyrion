import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { findCategoryById } from "@/lib/data/categories";
import { createRegulation, isSlugTaken } from "@/lib/data/regulations";
import { SlugTakenError } from "@/lib/domain/regulasi";
import { simpanRegulasi } from "./actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/sesi", () => ({ wajibAdmin: vi.fn(async () => ({ userId: "u1", role: "ADMIN" })) }));
vi.mock("@/lib/data/categories", () => ({ findCategoryById: vi.fn() }));
vi.mock("@/lib/data/regulations", () => ({
  createRegulation: vi.fn(),
  deleteRegulation: vi.fn(),
  getAdminRegulationById: vi.fn(),
  isSlugTaken: vi.fn(),
  updateRegulation: vi.fn(),
}));

const KATEGORI = "0198a3a0-0000-7000-8000-000000000001";
const simpan = (isian: Record<string, string>) => {
  const form = new FormData();
  for (const [kunci, nilai] of Object.entries(isian)) form.set(kunci, nilai);
  return simpanRegulasi({}, form);
};
const TERPAKAI = { name: ["Regulasi dengan nama ini sudah ada"] };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(isSlugTaken).mockResolvedValue(false);
  vi.mocked(findCategoryById).mockResolvedValue({ id: KATEGORI } as never);
});

describe("simpanRegulasi (F-11)", () => {
  it("nama dan kategori wajib: galat per kolom, tidak ada yang disimpan", async () => {
    const hasil = await simpan({ name: "", categoryId: "", description: "" });
    expect(Object.keys(hasil.galat ?? {}).sort()).toEqual(["categoryId", "name"]);
    expect(createRegulation).not.toHaveBeenCalled();
  });

  it("slug dibuat server dari nama", async () => {
    await simpan({ name: "Pedoman Contoh 2026", categoryId: KATEGORI, description: "" });
    expect(vi.mocked(createRegulation).mock.calls[0][1]).toBe("pedoman-contoh-2026");
    expect(redirect).toHaveBeenCalledWith("/admin/regulasi");
  });

  it("slug yang sudah dipakai ditolak", async () => {
    vi.mocked(isSlugTaken).mockResolvedValue(true);
    expect((await simpan({ name: "Pedoman Contoh", categoryId: KATEGORI, description: "" })).galat).toEqual(TERPAKAI);
    expect(createRegulation).not.toHaveBeenCalled();
  });

  it("slug direbut permintaan lain setelah pra-cek: tetap ditolak", async () => {
    vi.mocked(createRegulation).mockRejectedValue(new SlugTakenError());
    expect((await simpan({ name: "Pedoman Contoh", categoryId: KATEGORI, description: "" })).galat).toEqual(TERPAKAI);
  });

  it("nama tanpa huruf atau angka (slug kosong) ditolak", async () => {
    const hasil = await simpan({ name: "!!!!!", categoryId: KATEGORI, description: "" });
    expect(hasil.galat).toEqual({ name: ["Nama harus mengandung huruf atau angka"] });
    expect(createRegulation).not.toHaveBeenCalled();
  });
});
