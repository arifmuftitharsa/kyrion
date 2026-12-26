import { describe, expect, it } from "vitest";
import { daftarSumber } from "./sumber";

const sitasi = (heading: string | null, versi = "2") => ({ regulasi: "Peraturan Akademik", versi, heading });
const keterangan = (...isi: Parameters<typeof daftarSumber>[0]) => daftarSumber(isi).map((s) => s.keterangan);

describe("daftarSumber", () => {
  it("duplikat digabung, urutan kemunculan pertama dipertahankan", () => {
    expect(daftarSumber([sitasi("Pasal 5"), sitasi("Pasal 24"), sitasi("Pasal 5")])).toEqual([
      { regulasi: "Peraturan Akademik", keterangan: "Versi 2, Pasal 5" },
      { regulasi: "Peraturan Akademik", keterangan: "Versi 2, Pasal 24" },
    ]);
  });

  it("heading null tidak menyisakan koma", () => {
    expect(keterangan(sitasi(null))).toEqual(["Versi 2"]);
  });

  it("versi berbeda tidak digabung", () => {
    expect(keterangan(sitasi("Pasal 5", "1"), sitasi("Pasal 5", "2"))).toEqual([
      "Versi 1, Pasal 5",
      "Versi 2, Pasal 5",
    ]);
  });

  it("regulasi berbeda dengan versi dan bagian yang sama tidak digabung", () => {
    expect(daftarSumber([sitasi("Pasal 5"), { ...sitasi("Pasal 5"), regulasi: "Pedoman Akademik" }])).toHaveLength(2);
  });

  it("daftar kosong", () => {
    expect(daftarSumber([])).toEqual([]);
  });
});
