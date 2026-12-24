import path from "node:path";
import { expect, test } from "@playwright/test";
import { regulasiUji } from "../tests/fixture";

test.use({ storageState: path.join(__dirname, "../playwright/.auth/sivitasA.json") });

test("Sivitas melihat versi 2 sebagai versi berlaku, bukan versi 3 yang mendatang", async ({ page }) => {
  const regulasi = regulasiUji();
  const respons = await page.goto(`/regulasi/${regulasi.slug}`);
  expect(respons?.status()).toBe(200);

  await expect(page.getByRole("heading", { level: 1, name: regulasi.name })).toBeVisible();
  const berlaku = page.getByRole("region", { name: "Versi yang berlaku hari ini" });
  await expect(berlaku.getByRole("heading")).toHaveText("Versi 2");
  await expect(berlaku).toContainText("1 Januari 2025 – 31 Desember 2098");

  const butir = (nomor: string) =>
    page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: `Versi ${nomor}`, exact: true }) });
  await expect(butir("1")).toContainText("Digantikan");
  await expect(butir("2")).toContainText("Berlaku hari ini");
  await expect(butir("3")).toContainText("Mulai berlaku 1 Januari 2099");
});
