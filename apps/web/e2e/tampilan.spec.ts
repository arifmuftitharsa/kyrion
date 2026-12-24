import { expect, test } from "@playwright/test";
import { berkasSesi } from "./sesi";

test.use({ storageState: berkasSesi("sivitasA") });

const LEBAR = [320, 360, 768, 1024, 1280, 1920, 2560];

/** Halaman yang sudah memakai tampilan baru. */
const HALAMAN = ["/akun/sesi", "/tidak-ada"];

/** Dijalankan di dalam peramban: penyimpangan dari aturan tampilan di halaman yang sedang terbuka. */
function penyimpangan(sasaranMinimal: number) {
  const nama = (e: Element) => (e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 40);
  const terlihat = [...document.body.querySelectorAll("*")].filter((e) => {
    const { width, height } = e.getBoundingClientRect();
    return e.checkVisibility() && width > 1 && height > 1;
  });
  const { scrollWidth, clientWidth } = document.documentElement;
  return {
    pikselKeluarLayar: scrollWidth - clientWidth,
    bergarisBawah: terlihat.filter((e) => getComputedStyle(e).textDecorationLine !== "none").map(nama),
    sasaranTerlaluKecil: terlihat
      .filter((e) => e.matches("a[href], button, input, select, textarea, summary"))
      .filter((e) => Math.round(e.getBoundingClientRect().height) < sasaranMinimal)
      .map(nama),
    jumlahJudul: terlihat.filter((e) => e.matches("h1")).length,
  };
}

for (const jalur of HALAMAN) {
  test(`${jalur} rapi di ${LEBAR.length} lebar layar (N-02)`, async ({ page }) => {
    await page.goto(jalur);
    for (const lebar of LEBAR) {
      await page.setViewportSize({ width: lebar, height: 800 });
      expect(await page.evaluate(penyimpangan, lebar < 768 ? 44 : 24), `lebar ${lebar}`).toEqual({
        pikselKeluarLayar: 0,
        bergarisBawah: [],
        sasaranTerlaluKecil: [],
        jumlahJudul: 1,
      });
    }
  });
}
