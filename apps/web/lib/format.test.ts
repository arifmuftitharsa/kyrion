import { describe, expect, it } from "vitest";
import { formatJam, formatUkuranBerkas, formatWaktu } from "./format";

describe("formatUkuranBerkas", () => {
  it.each([
    [500, "500 B"],
    [358_400, "350 KB"],
    [1_258_291, "1,2 MB"],
    [10 * 1024 * 1024, "10 MB"],
  ])("%i byte menjadi %s", (bytes, expected) => {
    expect(formatUkuranBerkas(bytes)).toBe(expected);
  });
});

describe("formatWaktu", () => {
  it("menampilkan jam WIB, termasuk saat tanggalnya sudah berganti di Jakarta", () => {
    expect(formatWaktu("2026-12-24T01:31:00.000Z")).toBe("24 Des 2026, 08.31");
    expect(formatWaktu("2026-12-23T17:05:00.000Z")).toBe("24 Des 2026, 00.05");
  });
});

describe("formatJam", () => {
  it("menampilkan jam WIB dua digit", () => {
    expect(formatJam("2026-12-24T02:05:00.000Z")).toBe("09.05");
    expect(formatJam("2026-12-23T17:05:00.000Z")).toBe("00.05");
  });
});
