import { expect, type Page } from "@playwright/test";

const LEBAR = [320, 360, 640, 768, 1024, 1280, 1920, 2560];

/** Dijalankan di dalam peramban: penyimpangan dari aturan tampilan di halaman yang sedang terbuka. */
function penyimpangan(sasaranMinimal: number) {
  const nama = (e: Element) => (e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 40);
  const terlihat = [...document.body.querySelectorAll("*")].filter((e) => {
    const { width, height } = e.getBoundingClientRect();
    return e.checkVisibility() && width > 1 && height > 1;
  });
  const { scrollWidth, clientWidth } = document.documentElement;
  // Tautan yang ::after-nya menutupi seluruh baris: sasarannya baris itu, bukan teksnya.
  const sasaran = (e: Element) =>
    getComputedStyle(e, "::after").position === "absolute" ? e.closest("article, tr")! : e;
  return {
    pikselKeluarLayar: scrollWidth - clientWidth,
    bergarisBawah: terlihat.filter((e) => getComputedStyle(e).textDecorationLine !== "none").map(nama),
    sasaranTerlaluKecil: terlihat
      .filter((e) => e.matches("a[href], button, input, select, textarea, summary"))
      .filter((e) => Math.round(sasaran(e).getBoundingClientRect().height) < sasaranMinimal)
      .map(nama),
    jumlahJudul: terlihat.filter((e) => e.matches("h1")).length,
  };
}

/** Nama dan keterangan yang ditulis pengguna bisa berupa satu kata yang sangat panjang. */
function isiKataPanjang() {
  for (const e of document.querySelectorAll("main :is(h1, h2, h3, p, strong, dd, td, [data-baris], [data-baris] *)")) {
    if (e.childElementCount === 0) e.textContent = "Katasangatpanjang".repeat(7);
  }
}

/** Keadaan halaman yang sedang terbuka harus rapi dari HP kecil sampai monitor lebar (N-02). */
export async function periksaSemuaLebar(page: Page) {
  for (const lebar of LEBAR) {
    await page.setViewportSize({ width: lebar, height: 800 });
    expect(await page.evaluate(penyimpangan, lebar < 768 ? 44 : 24), `lebar ${lebar}`).toEqual({
      pikselKeluarLayar: 0,
      bergarisBawah: [],
      sasaranTerlaluKecil: [],
      jumlahJudul: 1,
    });
  }

  await page.evaluate(isiKataPanjang);
  for (const lebar of LEBAR) {
    await page.setViewportSize({ width: lebar, height: 800 });
    const { pikselKeluarLayar } = await page.evaluate(penyimpangan, 0);
    expect(pikselKeluarLayar, `kata panjang, lebar ${lebar}`).toBe(0);
  }
}
