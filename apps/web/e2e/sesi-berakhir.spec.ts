import { expect, test } from "@playwright/test";
import { berkasSesi } from "./sesi";

test.use({ storageState: berkasSesi("admin") });

// Sesi Admin tidak bisa dipakai lagi sesudahnya, jadi berkas ini berjalan terakhir (playwright.config.ts).
test("Sign out mengakhiri sesi dan menghapus menu dari layar (F-20)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Account menu/ }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Email kampus")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);

  const status = (await page.request.get("/api/v1/sessions")).status();
  expect(status).toBe(401);
});
