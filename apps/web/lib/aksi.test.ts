import { notFound, redirect } from "next/navigation";
import { describe, expect, it } from "vitest";
import { jalankanAksi } from "./aksi";

describe("jalankanAksi", () => {
  it("meneruskan jawaban server apa adanya", async () => {
    expect(await jalankanAksi(async () => ({ pesan: "Versi gagal disimpan. Coba lagi." }))).toEqual({
      pesan: "Versi gagal disimpan. Coba lagi.",
    });
  });

  it("koneksi yang putus menjadi pesan", async () => {
    const hasil = await jalankanAksi(() => Promise.reject(new TypeError("Failed to fetch")));
    expect(hasil).toEqual({ pesan: "Server tidak menjawab. Periksa koneksi Anda, lalu coba lagi." });
  });

  it("redirect dan 404 dari server tidak ditelan", async () => {
    await expect(jalankanAksi(async () => redirect("/masuk"))).rejects.toThrow("NEXT_REDIRECT");
    await expect(jalankanAksi(async () => notFound())).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });
});
