import { describe, expect, it } from "vitest";
import { namaCocok, pesanTolakHapus, regulasiBolehDihapus } from "./regulasi";

describe("regulasiBolehDihapus", () => {
  it.each([
    [0, true],
    [1, false],
    [5, false],
  ])("jumlah versi %i menghasilkan %s", (jumlahVersi, expected) => {
    expect(regulasiBolehDihapus(jumlahVersi)).toBe(expected);
  });
});

describe("pesanTolakHapus", () => {
  it("menyebut jumlah versi dan aturan hapus", () => {
    expect(pesanTolakHapus(3)).toBe(
      "Regulasi ini memiliki 3 versi dan tidak dapat dihapus. Hanya regulasi tanpa versi yang dapat dihapus.",
    );
  });
});

describe("namaCocok", () => {
  it.each([
    ["", true],
    ["   ", true],
    ["cuti", true],
    ["AKADEMIK", true],
    ["akademik  cuti", true],
    ["cuti biaya", false],
  ])("Prosedur Cuti Akademik dicari dengan %j: %s", (cari, expected) => {
    expect(namaCocok("Prosedur Cuti Akademik", cari)).toBe(expected);
  });
});
