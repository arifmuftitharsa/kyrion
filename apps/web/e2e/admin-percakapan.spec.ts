import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { akunUji } from "../tests/fixture";
import { kosongkanPercobaan } from "./percobaan";
import { berkasSesi } from "./sesi";

// Unik per percobaan, karena percakapan yang sudah disembunyikan tidak bisa dimunculkan lagi.
const PERTANYAAN = `Apa syarat cuti ${randomUUID().slice(0, 8)}?`;

test.describe.configure({ mode: "serial" });
test.use({ storageState: berkasSesi("admin") });

const baris = (page: Page) => page.getByRole("row").filter({ hasText: PERTANYAAN });

test("percakapan baru muncul di User chats; isinya baru terbuka setelah alasan diisi (F-47)", async ({
  page,
  browser,
}) => {
  kosongkanPercobaan();
  const sivitas = await (await browser.newContext({ storageState: berkasSesi("sivitasA") })).newPage();
  await sivitas.goto("/tanya");
  await sivitas.getByLabel("Pertanyaan", { exact: true }).fill(PERTANYAAN);
  await sivitas.getByRole("button", { name: "Send" }).click();
  await expect(sivitas.getByRole("article", { name: "Jawaban asisten" })).toBeVisible();
  await sivitas.context().close();

  await page.goto("/admin/percakapan");
  await expect(baris(page)).toContainText(akunUji().sivitasA.email);
  await baris(page).getByRole("link", { name: PERTANYAAN }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Open chat");
  await expect(page.getByRole("main")).not.toContainText(PERTANYAAN);

  await page.getByRole("button", { name: "Open chat" }).click();
  await expect(page.getByText("Alasan wajib diisi.")).toBeVisible();
  await expect(page.getByLabel("Alasan membuka percakapan")).toBeFocused();

  await page.getByLabel("Alasan membuka percakapan").fill("Uji peramban");
  await page.getByRole("button", { name: "Open chat" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("User chat");
  await expect(page.getByRole("main")).toBeFocused();
  await expect(page.getByRole("main")).toContainText(PERTANYAAN);

  await page.goto("/admin/audit");
  await expect(page.getByRole("listitem").filter({ hasText: "Uji peramban" }).first()).toContainText(
    "membuka percakapan pengguna",
  );
});

test("Hide from Admins menghilangkannya dari daftar Admin, tetapi tidak dari pemiliknya (F-47)", async ({
  page,
  browser,
}) => {
  await page.goto("/admin/percakapan");
  const alamat = await baris(page).getByRole("link", { name: PERTANYAAN }).getAttribute("href");
  await baris(page)
    .getByRole("button", { name: `Options for ${PERTANYAAN}` })
    .click();
  await page.getByRole("button", { name: "Hide from Admins" }).click();
  const sembunyikan = page.getByRole("dialog").getByRole("button", { name: "Hide chat" });

  // Koneksi putus: dialognya tetap terbuka supaya bisa dicoba lagi.
  await page.route("/admin/percakapan", (rute) =>
    rute.request().method() === "POST" ? rute.abort() : rute.continue(),
  );
  await sembunyikan.click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Server tidak menjawab.");
  await page.unroute("/admin/percakapan");

  await sembunyikan.click();
  await expect(baris(page)).toHaveCount(0);
  expect((await page.goto(alamat!))?.status()).toBe(404);

  const sivitas = await (await browser.newContext({ storageState: berkasSesi("sivitasA") })).newPage();
  await sivitas.goto("/tanya");
  await expect(sivitas.getByRole("link", { name: PERTANYAAN })).toBeVisible();
  await sivitas.context().close();
});
