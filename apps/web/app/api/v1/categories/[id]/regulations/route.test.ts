import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jagaRoute } from "@/lib/akses/jaga-route";
import { buatMasalah } from "@/lib/api/masalah";
import { findCategoryById } from "@/lib/data/categories";
import { getRegulationsByCategory } from "@/lib/data/regulations";
import type { Regulation } from "@/lib/types";
import { GET } from "./route";

// Lapisan data ditiru: modul asli (Prisma, next/server, server-only) tidak pernah dimuat.
vi.mock("@/lib/akses/jaga-route", () => ({ jagaRoute: vi.fn() }));
vi.mock("@/lib/data/categories", () => ({ findCategoryById: vi.fn() }));
vi.mock("@/lib/data/regulations", () => ({ getRegulationsByCategory: vi.fn() }));

const jagaMock = vi.mocked(jagaRoute);
const cariMock = vi.mocked(findCategoryById);
const daftarMock = vi.mocked(getRegulationsByCategory);

const ORIGIN = "http://localhost:3000";
const ID = "0198a3a0-0000-7000-8000-000000000001";
const VID = "0198a3a0-0000-7000-8000-0000000000b1";

const regulasi: Regulation = {
  slug: "aturan-contoh",
  name: "Aturan Contoh",
  category: "Energi",
  description: null,
  versions: [{ id: VID, versionNumber: "1.0", effectiveDate: "2020-01-01", status: "SAH", fileSize: 1234 }],
};

const panggil = (id: string = ID, query = "") =>
  GET(new Request(`${ORIGIN}/api/v1/categories/${id}/regulations${query}`), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  jagaMock.mockResolvedValue({ sesi: { userId: "u1", sesiId: "s1", email: "a@kampus.ac.id", role: "SIVITAS" } });
  cariMock.mockResolvedValue({ id: ID, name: "Energi", slug: "energi", regulationCount: 1 });
  daftarMock.mockResolvedValue([regulasi]);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/v1/categories/{id}/regulations", () => {
  it("syarat masuk, bentuk problem", async () => {
    await panggil();
    expect(jagaMock.mock.calls[0][0]).toBe("masuk");
    expect(jagaMock.mock.calls[0][2]).toBe("problem");
  });

  it("anonim -> 401, data tidak disentuh", async () => {
    jagaMock.mockResolvedValue({
      respons: buatMasalah("unauthenticated", new Request(ORIGIN), { detail: "Perlu masuk." }),
    });
    expect((await panggil()).status).toBe(401);
    expect(cariMock).not.toHaveBeenCalled();
    expect(daftarMock).not.toHaveBeenCalled();
  });

  it("200 ringkasan regulasi menurut slug kategori, tanpa daftar versi dan meta", async () => {
    const respons = await panggil();
    expect(respons.status).toBe(200);
    expect(respons.headers.get("Cache-Control")).toBe("no-store");
    expect(await respons.json()).toEqual({
      data: [
        {
          slug: "aturan-contoh",
          name: "Aturan Contoh",
          category: "Energi",
          description: null,
          currentVersion: { id: VID, versionNumber: "1.0", effectiveDate: "2020-01-01", status: "SAH" },
        },
      ],
    });
    expect(cariMock).toHaveBeenCalledWith(ID);
    expect(daftarMock).toHaveBeenCalledExactlyOnceWith("energi");
  });

  it("kategori kosong -> 200 data []", async () => {
    daftarMock.mockResolvedValue([]);
    const respons = await panggil();
    expect(respons.status).toBe(200);
    expect(await respons.json()).toEqual({ data: [] });
  });

  it("id bukan UUID -> 404 tanpa query", async () => {
    const respons = await panggil("bukan-uuid");
    expect(respons.status).toBe(404);
    expect(cariMock).not.toHaveBeenCalled();
    expect(daftarMock).not.toHaveBeenCalled();
  });

  it("kategori tidak ada -> 404, regulasi tidak dibaca", async () => {
    cariMock.mockResolvedValue(undefined);
    const respons = await panggil();
    expect(respons.status).toBe(404);
    expect(await respons.json()).toMatchObject({
      type: "/problems/not-found",
      detail: "Kategori tidak ditemukan.",
    });
    expect(daftarMock).not.toHaveBeenCalled();
  });

  it.each([
    ["?category=energi", "category"],
    ["?page=1", "page"],
    ["?x=1&x=2", "x"],
  ])("query %s -> 400 tanpa query data", async (query, field) => {
    const respons = await panggil(ID, query);
    expect(respons.status).toBe(400);
    expect(await respons.json()).toMatchObject({
      type: "/problems/validation-error",
      errors: [{ field }],
    });
    expect(cariMock).not.toHaveBeenCalled();
    expect(daftarMock).not.toHaveBeenCalled();
  });

  it.each([
    ["findCategoryById", () => cariMock.mockRejectedValue(new TypeError("jejak-rahasia"))],
    ["getRegulationsByCategory", () => daftarMock.mockRejectedValue(new TypeError("jejak-rahasia"))],
  ])("galat dari %s -> 500, log hanya nama galat", async (_nama, siapkan) => {
    siapkan();
    const respons = await panggil();
    expect(respons.status).toBe(500);
    expect(await respons.text()).not.toContain("jejak-rahasia");
    expect(console.error).toHaveBeenCalledWith("Galat daftar regulasi per kategori:", "TypeError");
  });
});
