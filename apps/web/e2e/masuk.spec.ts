import { expect, test, type Page } from "@playwright/test";
import { periksaSemuaLebar } from "./periksa-tampilan";

const ALAMAT = "uji-e2e-form@student.universitaspertamina.ac.id";
const MINTA_KODE = "**/api/auth/email-otp/send-verification-otp";
const KIRIM_KODE = "**/api/auth/sign-in/email-otp";

const isianEmail = (page: Page) => page.getByLabel("Email kampus");
const isianKode = (page: Page) => page.getByLabel("Kode 8 digit");

// Jawaban server ditiru: batas laju login (F-20) sudah diuji di akses.spec.ts.
async function sampaiLangkahKode(page: Page) {
  await page.route(MINTA_KODE, (rute) => rute.fulfill({ json: { success: true } }));
  await page.goto("/masuk");
  await isianEmail(page).fill(`  ${ALAMAT.toUpperCase()} `);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Check your email" })).toBeVisible();
}

test("email di luar kampus ditolak di bawah isiannya, tanpa mengirim apa pun", async ({ page }) => {
  let terkirim = 0;
  await page.route(MINTA_KODE, (rute) => {
    terkirim += 1;
    return rute.abort();
  });
  await page.goto("/masuk");
  await expect(isianEmail(page)).toHaveAccessibleDescription("Untuk mahasiswa, dosen, dan staf kampus.");

  await isianEmail(page).fill("nama@gmail.com");
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(isianEmail(page)).toBeFocused();
  await expect(isianEmail(page)).toHaveAccessibleDescription("Gunakan email kampus.");
  await expect(isianEmail(page)).toHaveValue("nama@gmail.com");
  expect(terkirim).toBe(0);
});

test("kode yang salah dijelaskan di isiannya; kode baru mengosongkan isian", async ({ page }) => {
  await sampaiLangkahKode(page);
  await expect(page.getByText(ALAMAT, { exact: true })).toBeVisible();
  await expect(isianKode(page)).toBeFocused();
  await expect(isianKode(page)).toHaveAccessibleDescription(/kode sudah dikirim\. Periksa juga folder spam\.$/);

  await page.route(KIRIM_KODE, (rute) => rute.fulfill({ status: 400, json: { code: "INVALID_OTP" } }));
  await isianKode(page).fill("12345678");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(isianKode(page)).toHaveAccessibleDescription("Kode salah atau sudah kedaluwarsa.");
  await expect(isianKode(page)).toBeFocused();

  await page.getByRole("button", { name: "Resend code" }).click();
  await expect(isianKode(page)).toHaveAccessibleDescription("Kode baru sudah diminta. Pakai kode yang terakhir masuk.");
  await expect(isianKode(page)).toHaveValue("");
  await expect(isianKode(page)).toBeFocused();
});

test("langkah kode rapi di semua lebar layar (N-02)", async ({ page }) => {
  await sampaiLangkahKode(page);
  await periksaSemuaLebar(page);
});

test("Change email kembali ke isian email dengan alamat yang tadi", async ({ page }) => {
  await sampaiLangkahKode(page);
  await page.getByRole("button", { name: "Change email" }).click();
  await expect(isianEmail(page)).toHaveValue(ALAMAT);
  await expect(isianEmail(page)).toBeFocused();
});

// Koneksi lambat: formulir dikirim peramban sendiri karena JavaScript belum datang.
test("email tidak pernah masuk ke alamat halaman", async ({ browser }) => {
  const konteks = await browser.newContext({ javaScriptEnabled: false });
  const page = await konteks.newPage();
  await page.goto("/masuk");
  await isianEmail(page).fill(ALAMAT);
  await isianEmail(page).press("Enter");
  await page.waitForLoadState();
  await expect(page).toHaveURL("/masuk");
  await expect(isianEmail(page)).toBeVisible();
  await konteks.close();
});
