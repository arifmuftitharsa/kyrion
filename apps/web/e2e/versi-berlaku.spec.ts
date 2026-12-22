import path from "node:path";
import { expect, test } from "@playwright/test";
import { regulasiUji } from "../tests/fixture";

test.use({ storageState: path.join(__dirname, "../playwright/.auth/sivitasA.json") });

test("Sivitas melihat versi 2 sebagai versi berlaku, bukan versi 3 yang mendatang", async ({ page }) => {
  const regulasi = regulasiUji();
  const respons = await page.goto(`/regulasi/${regulasi.slug}`);
  expect(respons?.status()).toBe(200);

  await expect(page.getByRole("heading", { level: 1, name: regulasi.name })).toBeVisible();
  await expect(page.getByText("Versi berlaku hari ini 2", { exact: true })).toBeVisible();
  await expect(page.getByText("Versi berlaku hari ini 3", { exact: true })).toHaveCount(0);

  const butir = (nomor: string) =>
    page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: `Versi ${nomor}`, exact: true }) });
  await expect(butir("2")).toContainText("Berlaku sejak");
  await expect(butir("3")).toContainText("Mulai berlaku");
});
