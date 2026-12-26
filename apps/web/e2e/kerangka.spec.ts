import { expect, test, type Page } from "@playwright/test";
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
