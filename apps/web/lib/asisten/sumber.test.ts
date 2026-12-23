import { describe, expect, it } from "vitest";
import { daftarSumber } from "./sumber";

const sitasi = (heading: string | null, versi = "2") => ({ regulasi: "Peraturan Akademik", versi, heading });

describe("daftarSumber", () => {
  it("duplikat digabung, urutan kemunculan pertama dipertahankan", () => {
    expect(daftarSumber([sitasi("Pasal 5"), sitasi("Pasal 24"), sitasi("Pasal 5")])).toEqual([
      "Peraturan Akademik, versi 2, Pasal 5",
      "Peraturan Akademik, versi 2, Pasal 24",
    ]);
  });

  it("heading null tidak menyisakan koma", () => {
    expect(daftarSumber([sitasi(null)])).toEqual(["Peraturan Akademik, versi 2"]);
  });

  it("versi berbeda tidak digabung", () => {
    expect(daftarSumber([sitasi("Pasal 5", "1"), sitasi("Pasal 5", "2")])).toEqual([
      "Peraturan Akademik, versi 1, Pasal 5",
      "Peraturan Akademik, versi 2, Pasal 5",
    ]);
  });

  it("daftar kosong", () => {
    expect(daftarSumber([])).toEqual([]);
  });
});
