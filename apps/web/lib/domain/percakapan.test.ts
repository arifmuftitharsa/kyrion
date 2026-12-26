import { describe, expect, it } from "vitest";
import { kelompokWaktu } from "./percakapan";

// 24 Desember 2026 pukul 00.30 WIB; di UTC masih 23 Desember.
const SEKARANG = new Date("2026-12-23T17:30:00Z");

const kelompok = (...waktu: string[]) =>
  kelompokWaktu(
    waktu.map((w) => ({ updatedAt: new Date(w) })),
    SEKARANG,
  ).map(([label, isi]) => [label, isi.length]);

describe("kelompokWaktu", () => {
  it("hari dihitung menurut WIB, bukan UTC dan bukan selisih 24 jam", () => {
    expect(kelompok("2026-12-23T17:00:00Z")).toEqual([["Today", 1]]);
    expect(kelompok("2026-12-23T16:59:59Z")).toEqual([["Yesterday", 1]]);
  });

  it.each([
    ["2026-12-22", "Previous 7 days"],
    ["2026-12-17", "Previous 7 days"],
    ["2026-12-16", "Previous 30 days"],
    ["2026-11-24", "Previous 30 days"],
    ["2026-11-23", "Older"],
    ["2025-12-24", "Older"],
  ])("%s masuk %s", (tanggal, label) => {
    expect(kelompok(`${tanggal}T05:00:00Z`)).toEqual([[label, 1]]);
  });

  it("jam server yang sedikit tertinggal tidak membuat percakapan baru jatuh ke Older", () => {
    expect(kelompok("2026-12-24T18:00:00Z")).toEqual([["Today", 1]]);
  });

  it("urutan daftar dipertahankan, dan kelompok tanpa isi tidak dibuat", () => {
    expect(
      kelompok("2026-12-23T17:10:00Z", "2026-12-23T17:05:00Z", "2026-12-20T05:00:00Z", "2026-01-01T05:00:00Z"),
    ).toEqual([
      ["Today", 2],
      ["Previous 7 days", 1],
      ["Older", 1],
    ]);
    expect(kelompok()).toEqual([]);
  });
});
