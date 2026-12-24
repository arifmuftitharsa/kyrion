import { expect, test } from "@playwright/test";
import { berkasSesi } from "./sesi";

test.use({ storageState: berkasSesi("sivitasA") });

// KYRION_AI_URL sengaja kosong di .env.test, jadi keadaannya sama dengan layanan asisten yang mati.
test("asisten mati: pesan jelas, laju tetap dibatasi, dan halaman lain tetap jalan (F-45, N-11)", async ({ page }) => {
  await page.goto("/tanya");
  const status = page.locator("#status-tanya");
  const kirim = async () => {
    await page.getByLabel("Pertanyaan").fill("Berapa SKS maksimal?");
    await page.getByRole("button", { name: "Kirim" }).click();
    await expect(page.getByRole("button", { name: "Kirim" })).toBeEnabled();
  };

  for (let i = 0; i < 3; i += 1) {
    await kirim();
    await expect(status).toContainText("tidak tersedia");
  }
  await kirim();
  await expect(status).toContainText("Coba lagi dalam");

  expect((await page.goto("/"))?.status()).toBe(200);
});
