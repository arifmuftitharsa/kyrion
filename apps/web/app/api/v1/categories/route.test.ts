import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jagaRoute } from "@/lib/akses/jaga-route";
import { buatMasalah } from "@/lib/api/masalah";
import { invalidasiKategori } from "@/lib/cache/kategori";
import {
  createCategory,
  getAdminCategoryBySlug,
  getCategoryPage,
  isCategorySlugTaken,
} from "@/lib/data/categories";
import { CategorySlugTakenError } from "@/lib/domain/kategori";
import { GET, POST } from "./route";

// Lapisan data ditiru: modul asli (Prisma, next/server, server-only) tidak pernah dimuat.
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/akses/jaga-route", () => ({ jagaRoute: vi.fn() }));
vi.mock("@/lib/cache/kategori", () => ({ invalidasiKategori: vi.fn() }));
vi.mock("@/lib/data/categories", () => ({
  createCategory: vi.fn(),
  getAdminCategoryBySlug: vi.fn(),
  getCategoryPage: vi.fn(),
  isCategorySlugTaken: vi.fn(),
}));

const jagaMock = vi.mocked(jagaRoute);
const halamanMock = vi.mocked(getCategoryPage);
const bentrokMock = vi.mocked(isCategorySlugTaken);
const buatMock = vi.mocked(createCategory);
const bacaUlangMock = vi.mocked(getAdminCategoryBySlug);

const ORIGIN = "http://localhost:3000";
const ID = "0198a3a0-0000-7000-8000-000000000001";
const kategori = { id: ID, name: "Energi", slug: "energi" };

const panggilGet = (query = "") => GET(new Request(`${ORIGIN}/api/v1/categories${query}`));

const panggilPost = (o: { origin?: string | null; body?: string } = {}) => {
  const origin = o.origin === undefined ? ORIGIN : o.origin;
  return POST(
    new Request(`${ORIGIN}/api/v1/categories`, {
      method: "POST",
      headers: origin === null ? {} : { Origin: origin },
      body: o.body ?? '{"name":"Energi"}',
    }),
  );
};

const harapMasalah = async (respons: Response, status: number, isi: object) => {
  expect(respons.status).toBe(status);
  expect(respons.headers.get("Content-Type")).toBe("application/problem+json");
  expect(await respons.json()).toMatchObject(isi);
};

const tanpaTulis = () => {
  expect(buatMock).not.toHaveBeenCalled();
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
  halamanMock.mockResolvedValue({ data: [kategori], total: 1 });
  bentrokMock.mockResolvedValue(false);
  bacaUlangMock.mockResolvedValue({ ...kategori, regulationCount: 0 });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// Daftar kategori hanya untuk Admin; penolakan penjaga harus berhenti sebelum data dibaca.
describe("GET /api/v1/categories: penjaga", () => {
  it("memakai syarat admin dan meneruskan respons penolakan apa adanya", async () => {
    const penolakan = buatMasalah("forbidden", new Request(ORIGIN), { detail: "Tidak diizinkan." });
    jagaMock.mockResolvedValue({ respons: penolakan });
    const respons = await panggilGet();
    expect(jagaMock.mock.calls[0][0]).toBe("admin");
    expect(jagaMock.mock.calls[0][2]).toBe("problem");
    expect(respons).toBe(penolakan);
    expect(halamanMock).not.toHaveBeenCalled();
  });
});

// Kontrak paginasi di OpenAPI: default page 1 dan limit 10, bentuk body, header no-store.
describe("GET /api/v1/categories: berhasil", () => {
  it("200 dengan data dan meta, no-store, argumen sesuai query", async () => {
    halamanMock.mockResolvedValue({ data: [kategori], total: 25 });
    const respons = await panggilGet("?page=2&limit=5");
    expect(respons.status).toBe(200);
    expect(respons.headers.get("Cache-Control")).toBe("no-store");
    expect(await respons.json()).toEqual({ data: [kategori], meta: { page: 2, limit: 5, total: 25 } });
    expect(halamanMock).toHaveBeenCalledWith(2, 5);
  });

  it("query kosong memakai default page 1 dan limit 10", async () => {
    const respons = await panggilGet();
    expect(halamanMock).toHaveBeenCalledWith(1, 10);
    expect((await respons.json()).meta).toMatchObject({ page: 1, limit: 10 });
  });
});

// Batas OpenAPI: page maksimum 10000, limit maksimum 50, keduanya bilangan bulat, parameter asing ditolak.
describe("GET /api/v1/categories: query tidak valid", () => {
  it("limit=51 -> 400 pada field limit, data tidak dibaca", async () => {
    await harapMasalah(await panggilGet("?limit=51"), 400, {
      type: "/problems/validation-error",
      errors: expect.arrayContaining([expect.objectContaining({ field: "limit" })]),
    });
    expect(halamanMock).not.toHaveBeenCalled();
  });

  it("page=10001 -> 400 pada field page", async () => {
    await harapMasalah(await panggilGet("?page=10001"), 400, {
      type: "/problems/validation-error",
      errors: expect.arrayContaining([expect.objectContaining({ field: "page" })]),
    });
    expect(halamanMock).not.toHaveBeenCalled();
  });

  it.each(["page", "limit"])("%s=abc -> 400 pada field itu", async (nama) => {
    await harapMasalah(await panggilGet(`?${nama}=abc`), 400, {
      errors: expect.arrayContaining([expect.objectContaining({ field: nama })]),
    });
    expect(halamanMock).not.toHaveBeenCalled();
  });

  it("parameter asing -> 400 dengan nama kunci asing", async () => {
    await harapMasalah(await panggilGet("?x=1"), 400, {
      errors: expect.arrayContaining([expect.objectContaining({ field: "x" })]),
    });
    expect(halamanMock).not.toHaveBeenCalled();
  });
});

// Galat tak terduga tidak boleh membocorkan pesan asli, baik ke klien maupun ke log.
describe("GET /api/v1/categories: galat tak terduga", () => {
  it("500, body tanpa pesan asli, log hanya nama galat", async () => {
    halamanMock.mockRejectedValue(new TypeError("jejak-rahasia"));
    const respons = await panggilGet();
    expect(respons.status).toBe(500);
    expect(await respons.text()).not.toContain("jejak-rahasia");
    expect(console.error).toHaveBeenCalledWith("Galat daftar kategori:", "TypeError");
  });
});

// Rute berbasis cookie: Origin diperiksa lebih dulu, lalu peran, sebelum ada penulisan.
describe("POST /api/v1/categories: penjaga", () => {
  it("Origin salah, kosong, atau \"null\" -> 403 dan tidak lanjut", async () => {
    for (const origin of ["https://evil.example", null, "null"]) {
      await harapMasalah(await panggilPost({ origin }), 403, { detail: "Origin tidak diizinkan." });
    }
    expect(jagaMock).not.toHaveBeenCalled();
    tanpaTulis();
  });

  it("respons penolakan penjaga diteruskan tanpa penulisan", async () => {
    const penolakan = buatMasalah("forbidden", new Request(ORIGIN), { detail: "Tidak diizinkan." });
    jagaMock.mockResolvedValue({ respons: penolakan });
    const respons = await panggilPost();
    expect(jagaMock.mock.calls[0][0]).toBe("admin");
    expect(respons).toBe(penolakan);
    tanpaTulis();
  });
});

// Body datang dari klien, jadi setiap bentuk salah harus ditolak sebelum menyentuh data.
describe("POST /api/v1/categories: body tidak valid", () => {
  it("JSON rusak -> 400 pada field body", async () => {
    await harapMasalah(await panggilPost({ body: "{rusak" }), 400, {
      type: "/problems/validation-error",
      errors: [expect.objectContaining({ field: "body" })],
    });
    tanpaTulis();
  });

  it.each([['{"name":""}'], ['{"name":"ab"}'], ['{"name":123}']])("body %s -> 422 pada field name", async (body) => {
    await harapMasalah(await panggilPost({ body }), 422, {
      type: "/problems/unprocessable-content",
      errors: expect.arrayContaining([expect.objectContaining({ field: "name" })]),
    });
    tanpaTulis();
  });

  it("name hanya simbol (slug kosong) -> 422 pada field name", async () => {
    await harapMasalah(await panggilPost({ body: '{"name":"!!!"}' }), 422, {
      errors: [expect.objectContaining({ field: "name" })],
    });
    expect(bentrokMock).not.toHaveBeenCalled();
    tanpaTulis();
  });

  it("field asing -> 422 dengan nama kunci asing", async () => {
    await harapMasalah(await panggilPost({ body: '{"name":"Energi","slug":"x"}' }), 422, {
      errors: expect.arrayContaining([expect.objectContaining({ field: "slug" })]),
    });
    tanpaTulis();
  });
});

// Slug unik dijaga dua lapis: pra-cek, dan galat database bila direbut request lain.
describe("POST /api/v1/categories: slug bentrok", () => {
  it("pra-cek mendapati slug dipakai -> 409 tanpa membuat", async () => {
    bentrokMock.mockResolvedValue(true);
    await harapMasalah(await panggilPost(), 409, { detail: "Kategori dengan nama serupa sudah ada." });
    expect(bentrokMock).toHaveBeenCalledWith("energi");
    tanpaTulis();
  });

  it("createCategory melempar CategorySlugTakenError -> 409 tanpa revalidate", async () => {
    buatMock.mockRejectedValue(new CategorySlugTakenError());
    await harapMasalah(await panggilPost(), 409, { detail: "Kategori dengan nama serupa sudah ada." });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

// Kontrak 201 di OpenAPI: Location, no-store, dan body yang dibaca ulang dari data.
describe("POST /api/v1/categories: berhasil", () => {
  it("201 dengan Location dan body dari getAdminCategoryBySlug", async () => {
    const respons = await panggilPost({ body: '{"name":"Energi"}' });
    expect(respons.status).toBe(201);
    expect(respons.headers.get("Location")).toBe(`/api/v1/categories/${ID}`);
    expect(respons.headers.get("Cache-Control")).toBe("no-store");
    expect(await respons.json()).toEqual({ data: kategori });
    expect(buatMock).toHaveBeenCalledWith("Energi", "energi");
    expect(bacaUlangMock).toHaveBeenCalledWith("energi");
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    expect(invalidasiKategori).toHaveBeenCalledTimes(1);
  });
});

// OpenAPI mendokumentasikan 500 bila kategori tersimpan tetapi gagal dibaca ulang.
describe("POST /api/v1/categories: galat tak terduga", () => {
  it("kategori tidak ditemukan setelah dibuat -> 500", async () => {
    bacaUlangMock.mockResolvedValue(undefined);
    await harapMasalah(await panggilPost(), 500, { type: "/problems/internal-error" });
  });

  it("500, body tanpa pesan asli, log hanya nama galat", async () => {
    bentrokMock.mockRejectedValue(new TypeError("jejak-rahasia"));
    const respons = await panggilPost();
    expect(respons.status).toBe(500);
    expect(await respons.text()).not.toContain("jejak-rahasia");
    expect(console.error).toHaveBeenCalledWith("Galat tambah kategori:", "TypeError");
    tanpaTulis();
  });
});
