import { expect, test, type Page } from "@playwright/test";
import { percakapanUji } from "../tests/fixture";
import { periksaSemuaLebar } from "./periksa-tampilan";
import { berkasSesi } from "./sesi";

const HP = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true };
const LAPTOP = { viewport: { width: 1280, height: 800 } };

const panel = (page: Page) => page.getByRole("navigation", { name: "Main" });
const bukaMenu = (page: Page) => page.getByRole("button", { name: "Open menu" });

test.describe("laci di HP", () => {
  test.use({ ...HP, storageState: berkasSesi("admin") });

  test("fokus masuk ke Close menu, dan Esc mengembalikannya ke tombol asal", async ({ page }) => {
    await page.goto("/admin/kategori");
    await expect(panel(page)).toBeHidden();
    await bukaMenu(page).click();
    await expect(panel(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "Close menu" })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(panel(page)).toBeHidden();
    await expect(bukaMenu(page)).toBeFocused();
  });

  test("tertutup setelah halaman tujuan tampil, juga bila tujuannya halaman yang sedang terbuka", async ({ page }) => {
    await page.goto("/admin/kategori");
    await bukaMenu(page).click();
    await panel(page).getByRole("link", { name: "Audit log" }).click();
    await expect(page).toHaveURL("/admin/audit");
    await expect(panel(page)).toBeHidden();

    await bukaMenu(page).click();
    await panel(page).getByRole("link", { name: "Audit log" }).click();
    await expect(panel(page)).toBeHidden();
  });

  test("menekan di luar laci hanya menutupnya, tidak ikut menekan isi di bawahnya", async ({ page }) => {
    await page.goto("/admin/regulasi");
    await page.locator("main").evaluate((isi) => {
      isi.addEventListener("click", () => isi.setAttribute("data-tembus", ""));
    });
    await bukaMenu(page).click();
    await page.mouse.click(345, 80);
    await expect(panel(page)).toBeHidden();
    await expect(page.locator("main[data-tembus]")).toHaveCount(0);

    // Kontrol positif: tekanan berikutnya sampai ke isi.
    await page.mouse.click(345, 80);
    await expect(page.locator("main[data-tembus]")).toHaveCount(1);
  });

  // Koneksi lambat: halaman sudah terlihat sebelum JavaScript-nya datang.
  test("laci yang dibuka sebelum JavaScript siap tidak tertutup sendiri", async ({ page }) => {
    let lepaskan = () => {};
    const tertahan = new Promise<void>((selesai) => (lepaskan = selesai));
    await page.route("**/*.js", async (rute) => {
      await tertahan;
      await rute.continue();
    });
    await page.goto("/admin/kategori", { waitUntil: "commit" });
    await bukaMenu(page).click();
    await expect(panel(page)).toBeVisible();

    lepaskan();
    await page.waitForFunction(() =>
      Object.keys(document.getElementById("panel") ?? {}).some((kunci) => kunci.startsWith("__reactProps")),
    );
    await page.waitForLoadState("networkidle");
    await expect(panel(page)).toBeVisible();
  });
});

test("laci terbuka tanpa JavaScript", async ({ browser }) => {
  const konteks = await browser.newContext({ ...HP, javaScriptEnabled: false, storageState: berkasSesi("sivitasA") });
  const page = await konteks.newPage();
  await page.goto("/tanya");
  await bukaMenu(page).click();
  await panel(page).getByRole("link", { name: "Regulations" }).click();
  await expect(page).toHaveURL("/");
  await konteks.close();
});

test.describe("panel di laptop", () => {
  test.use({ ...LAPTOP, storageState: berkasSesi("sivitasA") });

  test("selalu terlihat, menandai halaman yang terbuka, dan tidak memuat menu Admin", async ({ page }) => {
    await page.goto("/");
    await expect(bukaMenu(page)).toBeHidden();
    await expect(panel(page).getByRole("link", { name: "Regulations" })).toHaveAttribute("aria-current", "page");
    await expect(panel(page).locator('a[href^="/admin"]')).toHaveCount(0);
  });

  test("menu akun menempel di atas tombolnya dan tertutup setelah dipilih", async ({ page }) => {
    await page.goto("/");
    const tombol = page.getByRole("button", { name: /^Account menu/ });
    await tombol.click();
    const pilihan = page.getByRole("link", { name: "Active sessions" });
    const [kotakTombol, kotakPilihan] = [await tombol.boundingBox(), await pilihan.boundingBox()];
    expect(kotakPilihan!.y + kotakPilihan!.height).toBeLessThanOrEqual(kotakTombol!.y);

    await pilihan.click();
    await expect(page).toHaveURL("/akun/sesi");
    await expect(pilihan).toBeHidden();
  });

  test("Tab pertama adalah Lewati ke isi, dan fokusnya pindah ke isi", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Lewati ke isi" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#konten")).toBeFocused();
  });
});

test.describe("bilah sisi yang bisa dilipat", () => {
  test.use({ ...LAPTOP, storageState: berkasSesi("admin") });
  const lipat = (page: Page) => page.getByRole("button", { name: "Close sidebar" });
  const bentangkan = (page: Page) => page.getByRole("button", { name: "Open sidebar" });
  const kiriIsi = (page: Page) =>
    page.locator("main").evaluate((e) => Number.parseFloat(getComputedStyle(e).paddingLeft));

  test("isi memakai seluruh lebar, dan fokus pindah ke tombol pasangannya", async ({ page }) => {
    await page.goto("/admin/regulasi");
    await expect(bentangkan(page)).toBeHidden();
    expect(await kiriIsi(page)).toBeGreaterThan(200);

    await lipat(page).click();
    await expect(panel(page)).toBeHidden();
    await expect(bukaMenu(page)).toBeHidden();
    await expect(bentangkan(page)).toBeFocused();
    expect(await kiriIsi(page)).toBe(0);

    await page.keyboard.press("Enter");
    await expect(panel(page)).toBeVisible();
    await expect(lipat(page)).toBeFocused();
    expect(await kiriIsi(page)).toBeGreaterThan(200);
  });

  test("batasnya dengan isi terlihat, baik terbentang maupun terlipat: ada garis dan warnanya berbeda", async ({
    page,
  }) => {
    await page.goto("/admin/regulasi");
    const gaya = (pemilih: string, sisi: "right" | "bottom") =>
      page.locator(pemilih).evaluate((e, sisi) => {
        const g = getComputedStyle(e);
        return { garis: g.getPropertyValue(`border-${sisi}-width`), warna: g.backgroundColor };
      }, sisi);
    const isi = await page.locator("body").evaluate((e) => getComputedStyle(e).backgroundColor);

    const terbentang = await gaya("#panel", "right");
    expect(terbentang.garis).toBe("1px");
    expect(terbentang.warna).not.toBe(isi);

    await lipat(page).click();
    expect(await gaya("header[data-kerangka]", "bottom")).toEqual(terbentang);
  });

  test("pilihannya bertahan saat pindah halaman dan dimuat ulang, tanpa menggeser isi", async ({ page }) => {
    await page.goto("/admin/regulasi");
    await lipat(page).click();
    await page.reload();
    await expect(panel(page)).toBeHidden();
    await page.goto("/admin/audit");
    await expect(panel(page)).toBeHidden();
    const geser = await page.evaluate(
      () =>
        new Promise<number>((selesai) => {
          let jumlah = 0;
          new PerformanceObserver((d) => {
            for (const e of d.getEntries()) jumlah += (e as PerformanceEntry & { value: number }).value;
          }).observe({ type: "layout-shift", buffered: true });
          setTimeout(() => selesai(jumlah), 500);
        }),
    );
    expect(geser).toBe(0);

    await bentangkan(page).click();
    await page.reload();
    await expect(panel(page)).toBeVisible();
  });

  test("di HP tetap laci biasa walau pernah dilipat di layar lebar", async ({ page }) => {
    await page.goto("/admin/regulasi");
    await lipat(page).click();
    await page.setViewportSize(HP.viewport);
    await expect(bentangkan(page)).toBeHidden();
    await bukaMenu(page).click();
    await expect(panel(page)).toBeVisible();
    await expect(lipat(page)).toBeHidden();
  });

  test("percakapan yang dibuka punya satu judul di bilah atas", async ({ browser }) => {
    const konteks = await browser.newContext({ ...LAPTOP, storageState: berkasSesi("sivitasA") });
    const page = await konteks.newPage();
    await page.goto(`/tanya/${percakapanUji().milikA.id}`);
    await lipat(page).click();
    await periksaSemuaLebar(page);
    await konteks.close();
  });

  for (const jalur of ["/", "/tanya", "/admin/regulasi", "/admin/audit"]) {
    test(`${jalur} rapi di semua lebar layar saat dilipat (N-02)`, async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: "kyrion_bilah", value: "tutup", url: baseURL! }]);
      await page.goto(jalur);
      await expect(bentangkan(page)).toBeVisible();
      await periksaSemuaLebar(page);
    });
  }
});

test.describe("halaman lain tidak ikut diminta hanya karena tautannya terlihat", () => {
  for (const [akun, jalur] of [
    ["sivitasA", "/"],
    ["admin", "/admin/regulasi"],
  ] as const) {
    test.describe(akun, () => {
      test.use({ ...LAPTOP, storageState: berkasSesi(akun) });

      test(jalur, async ({ page }) => {
        const diambilAwal: string[] = [];
        page.on("request", (permintaan) => {
          if ("next-router-prefetch" in permintaan.headers()) diambilAwal.push(new URL(permintaan.url()).pathname);
        });
        await page.goto(jalur);
        await page.waitForLoadState("networkidle");
        expect(diambilAwal).toEqual([]);
      });
    });
  }
});
