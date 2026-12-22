import { describe, expect, it } from "vitest";
import { skemaKategoriUbah, skemaKueriKategori, skemaRegulasi } from "@/lib/skema";

describe("skemaKueriKategori", () => {
  it("memberi default page 1 dan limit 10", () => {
    expect(skemaKueriKategori.safeParse({}).data).toEqual({ page: 1, limit: 10 });
  });

  it("mengubah string query menjadi angka, termasuk nilai batas", () => {
    expect(skemaKueriKategori.safeParse({ page: "10000", limit: "50" }).data).toEqual({ page: 10000, limit: 50 });
  });

  it.each([
    { limit: "51" },
    { limit: "0" },
    { limit: "" },
    { limit: "2.5" },
    { limit: "abc" },
    { limit: ["1", "2"] },
    { page: "0" },
    { page: "10001" },
    { halaman: "1" },
  ])("menolak %o", (masukan) => {
    expect(skemaKueriKategori.safeParse(masukan).success).toBe(false);
  });
});

describe("skemaKategoriUbah", () => {
  it("menolak objek kosong dengan pesan jelas", () => {
    const hasil = skemaKategoriUbah.safeParse({});
    expect(hasil.error?.issues.map((i) => i.message)).toEqual(["Kirim minimal satu field untuk diubah"]);
  });

  it("menolak name: undefined", () => {
    expect(skemaKategoriUbah.safeParse({ name: undefined }).success).toBe(false);
  });

  it.each(["Pajak", "Energi"])("menerima name yang sah (%s)", (name) => {
    expect(skemaKategoriUbah.safeParse({ name }).data).toEqual({ name });
  });

  it.each(["x", "ab"])("tetap mewarisi batas minimal 3 karakter dari skemaKategori (%s)", (name) => {
    expect(skemaKategoriUbah.safeParse({ name }).success).toBe(false);
  });

  it.each([{ slug: "x" }, { name: "Pajak", nama: "y" }, { nama: "Pajak" }])(
    "menolak field asing: %o",
    (masukan) => {
      expect(skemaKategoriUbah.safeParse(masukan).success).toBe(false);
    },
  );
});

describe("skemaRegulasi", () => {
  const sah = { name: "Pajak", categoryId: "3f2b8c1e-9d4a-4f6b-8a2c-1e5d7b9c0a12" };
  const nama120 = "a".repeat(120);
  const deskripsi300 = "d".repeat(300);

  it.each([
    ["name 5 karakter", sah, { ...sah, description: null }],
    ["name 120 karakter", { ...sah, name: nama120 }, { ...sah, name: nama120, description: null }],
    ["description 300 karakter", { ...sah, description: deskripsi300 }, { ...sah, description: deskripsi300 }],
    ["description kosong (menjadi null)", { ...sah, description: "" }, { ...sah, description: null }],
  ])("menerima %s", (_kasus, masukan, harapan) => {
    expect(skemaRegulasi.safeParse(masukan).data).toEqual(harapan);
  });

  it.each([
    ["name 4 karakter", { ...sah, name: "abcd" }, "name"],
    ["name 121 karakter", { ...sah, name: "a".repeat(121) }, "name"],
    ["name hanya spasi", { ...sah, name: " ".repeat(10) }, "name"],
    ["name tidak ada", { categoryId: sah.categoryId }, "name"],
    ["categoryId bukan UUID", { ...sah, categoryId: "bukan-uuid" }, "categoryId"],
    ["description 301 karakter", { ...sah, description: "d".repeat(301) }, "description"],
  ])("menolak %s", (_kasus, masukan, field) => {
    const jalur = skemaRegulasi.safeParse(masukan).error?.issues.map((i) => i.path.join("."));
    expect(jalur).toEqual([field]);
  });

  it("membuang field tak dikenal, bukan menolaknya", () => {
    const hasil = skemaRegulasi.safeParse({ ...sah, pemilikId: "penyusup" });
    expect(hasil.data).toEqual({ ...sah, description: null });
  });
});
