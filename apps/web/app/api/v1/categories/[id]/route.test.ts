import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jagaRoute } from "@/lib/akses/jaga-route";
import { buatMasalah } from "@/lib/api/masalah";
import { deleteEmptyCategory, findCategoryById, isCategorySlugTaken, renameCategory } from "@/lib/data/categories";
import {
  CategoryHasRegulationsError,
  CategoryNotFoundError,
  CategorySlugTakenError,
  pesanTolakHapusKategori,
} from "@/lib/domain/kategori";
import { DELETE, GET, PATCH } from "./route";

// Lapisan data ditiru: modul asli (Prisma, next/server, server-only) tidak pernah dimuat.
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/lib/akses/jaga-route", () => ({ jagaRoute: vi.fn() }));
vi.mock("@/lib/data/categories", () => ({
  deleteEmptyCategory: vi.fn(),
  findCategoryById: vi.fn(),
  isCategorySlugTaken: vi.fn(),
  renameCategory: vi.fn(),
}));

const jagaMock = vi.mocked(jagaRoute);
const cariMock = vi.mocked(findCategoryById);
const bentrokMock = vi.mocked(isCategorySlugTaken);
const ubahMock = vi.mocked(renameCategory);
const hapusMock = vi.mocked(deleteEmptyCategory);

const ORIGIN = "http://localhost:3000";
const ID = "0198a3a0-0000-7000-8000-000000000001";
const kategori = { id: ID, name: "Energi", slug: "energi", regulationCount: 0 };
const HANDLER = { GET, PATCH, DELETE };
type Metode = keyof typeof HANDLER;
const SEMUA: Metode[] = ["GET", "PATCH", "DELETE"];
const MUTASI: Metode[] = ["PATCH", "DELETE"];

const panggil = (metode: Metode, o: { id?: string; origin?: string | null; body?: string } = {}) => {
  const id = o.id ?? ID;
  const origin = o.origin === undefined ? ORIGIN : o.origin;
  return HANDLER[metode](
    new Request(`${ORIGIN}/api/v1/categories/${id}`, {
      method: metode,
      headers: origin === null ? {} : { Origin: origin },
      body: metode === "PATCH" ? (o.body ?? '{"name":"Pangan"}') : undefined,
    }),
    { params: Promise.resolve({ id }) },
  );
};

const harapMasalah = async (respons: Response, status: number, isi: object) => {
  expect(respons.status).toBe(status);
  expect(respons.headers.get("Content-Type")).toBe("application/problem+json");
  expect(await respons.json()).toMatchObject(isi);
};

const tanpaTulis = () => {
  expect(ubahMock).not.toHaveBeenCalled();
  expect(hapusMock).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
};

beforeEach(() => {
  // resetAllMocks: antrean mockResolvedValueOnce tidak bocor antaruji.
  vi.resetAllMocks();
  // Nilai tiruan; env asli tidak dibaca.
  vi.stubEnv("BETTER_AUTH_SECRET", "x".repeat(32));
  vi.stubEnv("BETTER_AUTH_URL", ORIGIN);
  vi.spyOn(console, "error").mockImplementation(() => {});
  jagaMock.mockResolvedValue({ sesi: { userId: "u1", sesiId: "s1", email: "a@kampus.ac.id", role: "ADMIN" } });
  cariMock.mockResolvedValue(kategori);
  bentrokMock.mockResolvedValue(false);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("/api/v1/categories/{id}: penjaga", () => {
  it.each(MUTASI)("%s: Origin salah atau kosong -> 403 dan tidak lanjut", async (metode) => {
    for (const origin of ["https://evil.example", null, "null"]) {
      await harapMasalah(await panggil(metode, { origin }), 403, { detail: "Origin tidak diizinkan." });
    }
    expect(jagaMock).not.toHaveBeenCalled();
    expect(cariMock).not.toHaveBeenCalled();
    tanpaTulis();
  });

  it.each(SEMUA)("%s: syarat admin, bentuk problem", async (metode) => {
    await panggil(metode);
    expect(jagaMock.mock.calls[0][0]).toBe("admin");
    expect(jagaMock.mock.calls[0][2]).toBe("problem");
  });

  it.each(SEMUA)("%s: penolakan jagaRoute diteruskan, data tidak disentuh", async (metode) => {
    jagaMock.mockResolvedValue({
      respons: buatMasalah("forbidden", new Request(ORIGIN), { detail: "Tidak diizinkan." }),
    });
    expect((await panggil(metode)).status).toBe(403);
    expect(cariMock).not.toHaveBeenCalled();
    tanpaTulis();
  });

  it.each(SEMUA)("%s: id bukan UUID -> 404 tanpa query", async (metode) => {
    await harapMasalah(await panggil(metode, { id: "bukan-uuid" }), 404, { type: "/problems/not-found" });
    expect(cariMock).not.toHaveBeenCalled();
    tanpaTulis();
  });

  it.each(SEMUA)("%s: kategori tidak ada -> 404", async (metode) => {
    cariMock.mockResolvedValue(undefined);
    await harapMasalah(await panggil(metode), 404, { detail: "Kategori tidak ditemukan." });
    tanpaTulis();
  });

  it.each([
    ["GET", "Galat detail kategori"],
    ["PATCH", "Galat ubah kategori"],
    ["DELETE", "Galat hapus kategori"],
  ] as const)("%s: galat tak terduga -> 500, log hanya nama galat", async (metode, label) => {
    cariMock.mockRejectedValue(new TypeError("jejak-rahasia"));
    const respons = await panggil(metode);
    expect(respons.status).toBe(500);
    expect(await respons.text()).not.toContain("jejak-rahasia");
    expect(console.error).toHaveBeenCalledWith(`${label}:`, "TypeError");
  });
});

describe("GET /api/v1/categories/{id}", () => {
  it("200 hanya id, name, slug", async () => {
    const respons = await panggil("GET");
    expect(respons.status).toBe(200);
    expect(respons.headers.get("Cache-Control")).toBe("no-store");
    expect(await respons.json()).toEqual({ data: { id: ID, name: "Energi", slug: "energi" } });
  });
});

describe("PATCH /api/v1/categories/{id}", () => {
  it("200 dengan data terbaru; cek slug mengecualikan dirinya", async () => {
    cariMock.mockResolvedValueOnce(kategori).mockResolvedValueOnce({ ...kategori, name: "Pangan", slug: "pangan" });
    const respons = await panggil("PATCH");
    expect(respons.status).toBe(200);
    expect(respons.headers.get("Cache-Control")).toBe("no-store");
    expect(await respons.json()).toEqual({ data: { id: ID, name: "Pangan", slug: "pangan" } });
    expect(bentrokMock).toHaveBeenCalledWith("pangan", ID);
    expect(ubahMock).toHaveBeenCalledWith(ID, "Pangan", "pangan");
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("body bukan JSON -> 400", async () => {
    await harapMasalah(await panggil("PATCH", { body: "{rusak" }), 400, { type: "/problems/validation-error" });
    tanpaTulis();
  });

  it.each([
    ["{}", "body"],
    ["null", "body"],
    ['{"name":"ab"}', "name"],
    ['{"slug":"x","name":"Pangan"}', "slug"],
    ['{"name":"!!!"}', "name"],
  ])("body %s -> 422 pada field %s", async (body, field) => {
    await harapMasalah(await panggil("PATCH", { body }), 422, {
      errors: expect.arrayContaining([expect.objectContaining({ field })]),
    });
    tanpaTulis();
  });

  it("pra-cek slug bentrok -> 409", async () => {
    bentrokMock.mockResolvedValue(true);
    await harapMasalah(await panggil("PATCH"), 409, { detail: "Kategori dengan nama serupa sudah ada." });
    tanpaTulis();
  });

  it.each([
    [new CategorySlugTakenError(), 409],
    [new CategoryNotFoundError(), 404],
    [new TypeError(), 500],
  ])("renameCategory melempar %o -> %i tanpa revalidate", async (galat, status) => {
    ubahMock.mockRejectedValue(galat);
    expect((await panggil("PATCH")).status).toBe(status);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("hilang saat dibaca ulang -> 404, cache tetap diinvalidasi", async () => {
    cariMock.mockResolvedValueOnce(kategori).mockResolvedValueOnce(undefined);
    expect((await panggil("PATCH")).status).toBe(404);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("pembacaan ulang gagal -> 500, cache tetap diinvalidasi", async () => {
    cariMock.mockResolvedValueOnce(kategori).mockRejectedValueOnce(new TypeError());
    expect((await panggil("PATCH")).status).toBe(500);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });
});

describe("DELETE /api/v1/categories/{id}", () => {
  it("204 tanpa body", async () => {
    const respons = await panggil("DELETE");
    expect(respons.status).toBe(204);
    expect(await respons.text()).toBe("");
    expect(respons.headers.get("Cache-Control")).toBe("no-store");
    expect(hapusMock).toHaveBeenCalledWith(ID, { actorId: "u1", keterangan: expect.any(String) });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("masih dipakai (pra-cek) -> 409 dengan jumlah regulasi", async () => {
    cariMock.mockResolvedValue({ ...kategori, regulationCount: 3 });
    await harapMasalah(await panggil("DELETE"), 409, {
      type: "/problems/state-conflict",
      detail: pesanTolakHapusKategori(3),
    });
    tanpaTulis();
  });

  it("balapan: regulasi masuk setelah pra-cek -> 409 dengan jumlah terbaru", async () => {
    cariMock.mockResolvedValueOnce(kategori).mockResolvedValueOnce({ ...kategori, regulationCount: 2 });
    hapusMock.mockRejectedValue(new CategoryHasRegulationsError());
    await harapMasalah(await panggil("DELETE"), 409, { detail: pesanTolakHapusKategori(2) });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    [new CategoryNotFoundError(), 404],
    [new TypeError(), 500],
  ])("deleteEmptyCategory melempar %o -> %i tanpa revalidate", async (galat, status) => {
    hapusMock.mockRejectedValue(galat);
    expect((await panggil("DELETE")).status).toBe(status);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
