import { expect, test, type Page } from "@playwright/test";
import { regulasiUji } from "../tests/fixture";
import { berkasSesi } from "./sesi";

test.use({ storageState: berkasSesi("sivitasA") });

const { name: NAMA, slug: SLUG, category: KATEGORI } = regulasiUji();

const kotak = (page: Page) => page.getByRole("searchbox", { name: "Cari nama regulasi" });
const baris = (page: Page) => page.getByRole("link", { name: NAMA });

test("menyaring sambil mengetik, dan saringannya tersimpan di alamat halaman", async ({ page }) => {
  await page.goto("/");
  await kotak(page).pressSequentially("tidak ada");
  await expect(page.getByRole("heading", { name: "Tidak ada yang cocok" })).toBeVisible();
  await expect(page).toHaveURL("/?cari=tidak+ada");
  await expect(kotak(page)).toBeFocused();

  await kotak(page).fill("UJI regulasi");
  await expect(baris(page)).toBeVisible();
  await expect(page.getByRole("status")).toHaveText(/^\d+ regulasi$/);

  await page.getByRole("combobox", { name: "Kategori" }).selectOption({ label: KATEGORI.name });
  await expect(page).toHaveURL(`/?cari=UJI+regulasi&kategori=${KATEGORI.slug}`);
  await expect(baris(page)).toBeVisible();
});

test("tombol Kembali dari halaman regulasi memulihkan saringan", async ({ page }) => {
  await page.goto("/?cari=uji");
  await baris(page).click();
  await expect(page).toHaveURL(`/regulasi/${SLUG}`);
  await page.goBack();
  await expect(kotak(page)).toHaveValue("uji");
  await expect(baris(page)).toBeVisible();
});

// Saringan yang masih menunggu jeda akan membatalkan perpindahan halaman kalau dikirim belakangan.
test("baris yang diklik tepat setelah mengetik tetap terbuka", async ({ page }) => {
  await page.route(`**/regulasi/${SLUG}?*`, async (rute) => {
    await new Promise((lanjut) => setTimeout(lanjut, 600)); // lebih lama dari jeda mengetik
    await rute.continue();
  });
  await page.goto("/");
  await kotak(page).pressSequentially("uji");
  await baris(page).click();
  await expect(page.getByRole("heading", { level: 1, name: NAMA })).toBeVisible();
  await expect(page).toHaveURL(`/regulasi/${SLUG}`);
});

test("Clear filters mengosongkan kotak cari dan mengembalikan fokus ke sana", async ({ page }) => {
  await page.goto(`/?cari=parkir&kategori=${KATEGORI.slug}`);
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(baris(page)).toBeVisible();
  await expect(page).toHaveURL("/");
  await expect(kotak(page)).toHaveValue("");
  await expect(kotak(page)).toBeFocused();
  await expect(page.getByRole("combobox", { name: "Kategori" })).toHaveValue("");
});

test("Regulations di bilah sisi menghapus saringan, juga yang baru saja diketik", async ({ page }) => {
  const menu = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Regulations" });
  await page.goto("/?cari=parkir");
  await menu.click();
  await expect(page).toHaveURL("/");
  await expect(kotak(page)).toHaveValue("");
  await expect(baris(page)).toBeVisible();

  await kotak(page).pressSequentially("parkir");
  await menu.click();
  await expect(kotak(page)).toHaveValue("");
  await page.waitForTimeout(600);
  await expect(page).toHaveURL("/");
  await expect(baris(page)).toBeVisible();
});

test("tanpa JavaScript, kotak cari dan kategori tetap menyaring", async ({ browser }) => {
  const konteks = await browser.newContext({ javaScriptEnabled: false, storageState: berkasSesi("sivitasA") });
  const page = await konteks.newPage();
  await page.goto("/");
  await kotak(page).fill("parkir");
  await kotak(page).press("Enter");
  await expect(page.getByRole("heading", { name: "Tidak ada yang cocok" })).toBeVisible();

  await page.getByRole("link", { name: "Clear filters" }).click();
  await page.getByRole("combobox", { name: "Kategori" }).selectOption({ label: KATEGORI.name });
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(`/?cari=&kategori=${KATEGORI.slug}`);
  await expect(baris(page)).toBeVisible();
  await konteks.close();
});
