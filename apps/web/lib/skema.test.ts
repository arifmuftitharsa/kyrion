import { describe, expect, it } from "vitest";
import { skemaKategoriUbah, skemaKueriKategori } from "@/lib/skema";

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
