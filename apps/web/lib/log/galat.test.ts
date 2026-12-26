import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { catatGalat } from "./galat";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

const berkode = (code: unknown) => Object.assign(new Error("postgresql://kyrion:rahasia@db/kyrion"), { code });

describe("catatGalat", () => {
  it("mencatat nama kelas saja, tanpa pesan dan stack", () => {
    catatGalat("simpanVersi gagal", new TypeError("postgresql://kyrion:rahasia@db/kyrion"));
    expect(console.error).toHaveBeenCalledExactlyOnceWith("simpanVersi gagal:", "TypeError");
  });

  it.each(["P2022", "ENOENT", "ERR_INVALID_ARG_TYPE"])(
    "menambahkan kode %s supaya penyebabnya bisa dilacak",
    (kode) => {
      catatGalat("simpanVersi gagal", berkode(kode));
      expect(console.error).toHaveBeenCalledExactlyOnceWith("simpanVersi gagal:", `Error ${kode}`);
    },
  );

  it.each(["budi@contoh.id", "p2022", "NILAI DARI PENGGUNA", "A".repeat(41), "", 23505, null])(
    "mengabaikan kode yang bukan konstanta: %s",
    (kode) => {
      catatGalat("simpanVersi gagal", berkode(kode));
      expect(console.error).toHaveBeenCalledExactlyOnceWith("simpanVersi gagal:", "Error");
    },
  );

  it.each(["teks rahasia", undefined, { pesan: "rahasia" }])(
    "tidak mencetak nilai lempar yang bukan Error",
    (nilai) => {
      catatGalat("simpanVersi gagal", nilai);
      expect(console.error).toHaveBeenCalledExactlyOnceWith("simpanVersi gagal:", "galat tidak dikenal");
    },
  );
});
