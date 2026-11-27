import { describe, expect, it } from "vitest";
import { skemaKategoriUbah } from "@/lib/skema";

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
