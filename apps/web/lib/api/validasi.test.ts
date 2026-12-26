import { describe, expect, it } from "vitest";
import { susunGalatField } from "@/lib/api/daftar-regulasi";
import { skemaKategori, skemaKategoriUbah, skemaKueriKategori } from "@/lib/skema";
import { bacaJson, galatQuery, galatValidasi } from "./validasi";

const URL_UJI = "http://localhost/api/v1/categories";
const kirim = (body: string) => new Request(URL_UJI, { method: "POST", body });

describe("bacaJson", () => {
  it("body JSON valid: mengembalikan data", async () => {
    expect(await bacaJson(kirim('{"name":"Energi"}'))).toEqual({ ok: true, data: { name: "Energi" } });
  });

  it.each(["{rusak", ""])("body bukan JSON (%j): 400 validation-error", async (body) => {
    const hasil = await bacaJson(kirim(body));
    if (hasil.ok) throw new Error("seharusnya gagal");
    expect(hasil.res.status).toBe(400);
    expect(await hasil.res.json()).toMatchObject({
      type: "/problems/validation-error",
      detail: "Body harus JSON yang valid.",
      errors: [{ field: "body", message: "Body harus JSON yang valid." }],
    });
  });
});

describe("susunGalatField", () => {
  it('tanpa argumen kedua, masalah tanpa path tetap berlabel "query"', () => {
    expect(susunGalatField(skemaKategoriUbah.safeParse({}).error!)).toEqual([
      { field: "query", message: "Kirim minimal satu field untuk diubah" },
    ]);
  });
});

describe("galatQuery", () => {
  it("400 dengan field dari parameter yang salah", async () => {
    const res = galatQuery(skemaKueriKategori.safeParse({ limit: "0" }).error!, new Request(URL_UJI));
    expect(res.status).toBe(400);
    const badan = await res.json();
    expect(badan).toMatchObject({ type: "/problems/validation-error", detail: "Parameter query tidak valid." });
    expect(badan.errors).toEqual([expect.objectContaining({ field: "limit" })]);
  });
});

describe("galatValidasi", () => {
  const request = new Request(URL_UJI);

  it("422 dengan field dari path masalah", async () => {
    const res = galatValidasi(skemaKategori.safeParse({ name: "ab" }).error!, request);
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({
      type: "/problems/unprocessable-content",
      detail: "Isi permintaan tidak lolos validasi.",
      errors: [{ field: "name", message: "Nama kategori minimal 3 karakter" }],
    });
  });

  it('masalah tanpa path (refine) berlabel "body", bukan "query"', async () => {
    const res = galatValidasi(skemaKategoriUbah.safeParse({}).error!, request);
    expect((await res.json()).errors).toEqual([{ field: "body", message: "Kirim minimal satu field untuk diubah" }]);
  });

  it("kunci asing menjadi field tersendiri", async () => {
    const res = galatValidasi(skemaKategoriUbah.safeParse({ slug: "x" }).error!, request);
    const { errors } = await res.json();
    expect(errors).toContainEqual({ field: "slug", message: "Parameter tidak dikenal" });
    expect(errors).not.toContainEqual(expect.objectContaining({ field: "query" }));
  });
});
