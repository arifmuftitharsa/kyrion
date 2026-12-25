import { expect, test, type Page } from "@playwright/test";
import { regulasiUji } from "../tests/fixture";
import { buatPdf } from "./pdf";
import { periksaSemuaLebar } from "./periksa-tampilan";
import { berkasSesi } from "./sesi";

test.use({ storageState: berkasSesi("admin") });

const VERSI_BARU = `/admin/regulasi/${regulasiUji().slug}/versi/baru`;
const PDF = buatPdf("aturan-uji");
const TERLALU_BESAR = { ...PDF, name: "pindaian.pdf", buffer: Buffer.alloc(10 * 1024 * 1024 + 1) };

const berkas = (page: Page) => page.getByLabel(/^Berkas PDF/);
const simpan = (page: Page) => page.getByRole("button", { name: "Save draft" });

async function isiTanggal(page: Page, tanggal: string, bulan: string, tahun: string) {
  await page.getByLabel("Tanggal", { exact: true }).fill(tanggal);
  await page.getByLabel("Bulan").selectOption({ label: bulan });
  await page.getByLabel("Tahun").fill(tahun);
}

/** Menahan berkas JavaScript sampai fungsi yang dikembalikan dipanggil. */
async function tahanJavaScript(page: Page) {
  let lepaskan = () => {};
  const tertahan = new Promise<void>((selesai) => (lepaskan = selesai));
  await page.route("**/*.js", async (rute) => {
    await tertahan;
    await rute.continue();
  });
  return lepaskan;
}

test("isian salah: pesannya di bawah isian, fokus ke sana, dan PDF yang dipilih tidak hilang", async ({ page }) => {
  await page.goto(VERSI_BARU);
  await page.getByLabel("Nomor versi").fill("9.9");
  await isiTanggal(page, "31", "Juni", "2027");
  await berkas(page).setInputFiles(PDF);
  await simpan(page).click();

  await expect(page.getByText("Tanggal mulai berlaku tidak ada di kalender.")).toBeVisible();
  await expect(page.getByLabel("Tanggal", { exact: true })).toBeFocused();
  await expect(page.getByLabel("Bulan")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Nomor versi")).toHaveValue("9.9");
  await expect(page.getByLabel("Bulan")).toHaveValue("6");
  await expect(page.getByText(PDF.name)).toBeVisible();
  expect(await berkas(page).evaluate((isian: HTMLInputElement) => isian.files?.length)).toBe(1);
  await periksaSemuaLebar(page);
});

test("PDF terlalu besar ditolak sebelum dikirim, sampai diganti", async ({ page }) => {
  let terkirim = 0;
  page.on("request", (permintaan) => {
    // Laporan Web Vitals juga POST, tetapi bukan kiriman formulir.
    if (permintaan.method() === "POST" && !permintaan.url().endsWith("/api/v1/vitals")) terkirim += 1;
  });
  const pesan = page.getByText("Ukuran berkas maksimal 10 MB.");

  await page.goto(VERSI_BARU);
  await berkas(page).setInputFiles(TERLALU_BESAR);
  await expect(pesan).toBeVisible();
  await simpan(page).click();
  await expect(berkas(page)).toBeFocused();
  expect(terkirim).toBe(0);

  await berkas(page).setInputFiles(PDF);
  await expect(pesan).toHaveCount(0);
  await simpan(page).click();
  await expect(page.getByText("Nomor versi wajib diisi.")).toBeVisible();
  expect(terkirim).toBe(1);
});

test("galat untuk PDF yang lama hilang begitu PDF lain dipilih", async ({ page }) => {
  await page.goto(VERSI_BARU);
  await page.getByLabel("Nomor versi").fill("9.9");
  await isiTanggal(page, "1", "Juni", "2027");
  await berkas(page).setInputFiles({ ...PDF, buffer: Buffer.from("bukan PDF") });
  await simpan(page).click();
  await expect(page.getByText("Berkas bukan PDF yang valid.")).toBeVisible();
  await berkas(page).setInputFiles(PDF);
  await expect(page.getByText("Berkas bukan PDF yang valid.")).toHaveCount(0);
  await expect(berkas(page)).not.toHaveAttribute("aria-invalid");
});

test("koneksi putus saat menyimpan: semua isian tetap ada dan bisa dikirim lagi", async ({ page }) => {
  await page.goto(VERSI_BARU);
  await page.getByLabel("Nomor versi").fill("9.9");
  await isiTanggal(page, "31", "Juni", "2027");
  await berkas(page).setInputFiles(PDF);

  await page.route(VERSI_BARU, (rute) => (rute.request().method() === "POST" ? rute.abort() : rute.continue()));
  await simpan(page).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Server tidak menjawab. Periksa koneksi Anda, lalu coba lagi.",
  );
  await expect(page.getByLabel("Nomor versi")).toHaveValue("9.9");
  await expect(page.getByText(PDF.name)).toBeVisible();

  await page.unroute(VERSI_BARU);
  await simpan(page).click();
  await expect(page.getByText("Tanggal mulai berlaku tidak ada di kalender.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

// Koneksi lambat: formulir sudah terlihat sebelum JavaScript-nya datang.
test("PDF yang dipilih sebelum JavaScript siap tetap terlihat namanya", async ({ page }) => {
  const lepaskan = await tahanJavaScript(page);
  await page.goto(VERSI_BARU, { waitUntil: "commit" });
  await berkas(page).setInputFiles(PDF);
  await expect(page.getByText("Pilih PDF atau seret ke sini")).toBeVisible();
  lepaskan();
  await expect(page.getByText(PDF.name)).toBeVisible();
});

test("tanpa JavaScript, formulir tetap memberi galat dan mempertahankan isiannya", async ({ browser }) => {
  const konteks = await browser.newContext({ javaScriptEnabled: false, storageState: berkasSesi("admin") });
  const page = await konteks.newPage();
  await page.goto("/admin/kategori/baru");
  await page.getByLabel("Nama kategori").fill(regulasiUji().category.name.toUpperCase());
  await page.getByRole("button", { name: "Create category" }).click();
  await expect(page.getByText("Kategori dengan nama serupa sudah ada.")).toBeVisible();
  await expect(page.getByLabel("Nama kategori")).toHaveValue(regulasiUji().category.name.toUpperCase());
  await konteks.close();
});

test("Verify file: hasil lama tidak tampil di samping nama berkas yang baru dipilih (F-33)", async ({ page }) => {
  await page.goto("/admin/verifikasi");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText("Pilih berkas PDF yang akan diperiksa.")).toBeVisible();

  await berkas(page).setInputFiles(PDF);
  let lepaskan = () => {};
  const tertahan = new Promise<void>((selesai) => (lepaskan = selesai));
  await page.route("/admin/verifikasi", async (rute) => {
    await tertahan;
    await rute.continue();
  });
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("button", { name: "Checking…" })).toBeVisible();
  await expect(berkas(page)).toBeDisabled();
  lepaskan();
  await expect(page.getByRole("heading", { name: "Tidak cocok" })).toBeVisible();
  await expect(page.getByText(PDF.name)).toBeVisible();

  await berkas(page).setInputFiles(buatPdf("lain"));
  await expect(page.getByRole("heading", { name: "Tidak cocok" })).toHaveCount(0);
});

test("seluruh baris regulasi membuka daftar versinya, dan titik tiganya tidak ikut tertutup", async ({ page }) => {
  await page.goto("/admin/regulasi");
  const baris = page.getByRole("row").filter({ hasText: regulasiUji().name });
  await baris.getByRole("button", { name: `Options for ${regulasiUji().name}` }).click();
  await expect(page.getByRole("link", { name: "View as reader" })).toBeVisible();
  await page.keyboard.press("Escape");

  // Yang ditekan tautan yang membentang di atas selnya, jadi lewat posisinya di layar.
  const kategori = (await baris.getByText(regulasiUji().category.name).boundingBox())!;
  await page.mouse.click(kategori.x + kategori.width / 2, kategori.y + kategori.height / 2);
  await expect(page.getByRole("heading", { level: 1, name: regulasiUji().name })).toBeVisible();
});
