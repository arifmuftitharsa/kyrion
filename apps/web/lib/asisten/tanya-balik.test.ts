import { describe, expect, it } from "vitest";
import { mintaTanggalDitulis, petakanTombol } from "./tanya-balik";

const asal = { pertanyaan: "Berapa batas SKS tanggal 1/2/2026?", percakapanId: "p-1" };
const HARI_INI = "2026-12-20";

describe("petakanTombol", () => {
  it("(a) tanggal ambigu: tiap tombol mengirim tanggalnya", () => {
    const tombol = petakanTombol(
      asal,
      { pilihan: ["1 Februari", "2 Januari"], tanggal_pilihan: ["2026-02-01", "2026-01-02"], tanggal_acuan: null },
      HARI_INI,
    );
    expect(tombol.map((t) => t.masukan)).toEqual([
      { ...asal, tanggalDipilih: "2026-02-01" },
      { ...asal, tanggalDipilih: "2026-01-02" },
    ]);
  });

  it("(b) dari model: pilihanDipilih, pertanyaan tetap, label panjang dipotong 100 code point", () => {
    const tombol = petakanTombol(
      asal,
      { pilihan: ["Sarjana", "😀".repeat(120)], tanggal_pilihan: [], tanggal_acuan: HARI_INI },
      HARI_INI,
    );
    expect(tombol.map((t) => t.masukan)).toEqual([
      { ...asal, pilihanDipilih: "Sarjana" },
      { ...asal, pilihanDipilih: "😀".repeat(100) },
    ]);
  });

  it("(c) tanggal kabur: pertama = hari ini, kedua hanya fokus", () => {
    const tombol = petakanTombol(
      asal,
      { pilihan: ["Hari ini", "Tanggal lain"], tanggal_pilihan: [], tanggal_acuan: null },
      HARI_INI,
    );
    expect(tombol).toEqual([
      { label: "Hari ini", masukan: { ...asal, tanggalDipilih: HARI_INI } },
      { label: "Tanggal lain", masukan: null },
    ]);
  });

  it("(d) tanggalDipilih sebelumnya ikut dikirim; pilihan lama tidak", () => {
    const [tombol] = petakanTombol(
      { ...asal, tanggalDipilih: "2026-02-01", pilihanDipilih: "lama" },
      { pilihan: ["Sarjana", "Magister"], tanggal_pilihan: [], tanggal_acuan: "2026-02-01" },
      HARI_INI,
    );
    expect(tombol.masukan).toEqual({ ...asal, tanggalDipilih: "2026-02-01", pilihanDipilih: "Sarjana" });
  });
});

describe("mintaTanggalDitulis", () => {
  const balik = { status: "TANYA_BALIK" as const, tanggal_pilihan: [], tanggal_acuan: null };

  it("hanya untuk tanya balik tanpa tanggal acuan dan tanpa tanggal pilihan", () => {
    expect(mintaTanggalDitulis(balik)).toBe(true);
    expect(mintaTanggalDitulis({ ...balik, tanggal_pilihan: ["2026-02-01", "2026-01-02"] })).toBe(false);
    expect(mintaTanggalDitulis({ ...balik, tanggal_acuan: HARI_INI })).toBe(false);
  });

  it("penolakan tanpa tanggal acuan bukan permintaan tanggal", () => {
    expect(mintaTanggalDitulis({ ...balik, status: "TOLAK" })).toBe(false);
  });
});
