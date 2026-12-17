import { describe, expect, it } from "vitest";
import { sitasiTersimpan } from "./sitasi";

describe("sitasiTersimpan", () => {
  it("hanya regulasi, versi, heading; kutipan, chunk_id, dan halaman dibuang", () => {
    const tersimpan = [
      {
        jenis: "potongan",
        regulasi: "Peraturan Akademik",
        versi: "2",
        heading: null,
        version_id: "v",
        chunk_id: "c",
        page_start: 1,
        page_end: 2,
        kutipan: "rahasia",
      },
    ];
    expect(sitasiTersimpan(tersimpan)).toEqual([{ regulasi: "Peraturan Akademik", versi: "2", heading: null }]);
  });

  it.each([null, "x", {}, [null, 1, { regulasi: "tanpa versi" }]])("bentuk tak dikenal %j diabaikan", (nilai) => {
    expect(sitasiTersimpan(nilai)).toEqual([]);
  });
});
