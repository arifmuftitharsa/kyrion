import { randomUUID } from "node:crypto";
import { appendFileSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { akunUji } from "../tests/fixture";
import { buatPdf, type BerkasUji } from "./pdf";
import { periksaSemuaLebar } from "./periksa-tampilan";
import { berkasSesi } from "./sesi";

// Satu alur dari kategori baru sampai versi pengganti; tiap uji melanjutkan uji sebelumnya.
test.describe.configure({ mode: "serial" });
test.use({ storageState: berkasSesi("admin") });

// Unik per percobaan: percobaan ulang di CI memakai basis data yang sama.
const KODE = randomUUID().slice(0, 8);
const KATEGORI = `Kategori ${KODE}`;
const REGULASI = `Aturan ${KODE}`;
const VERSI = `/admin/regulasi/aturan-${KODE}/versi`;

const PDF_1 = buatPdf("versi-1");
const PDF_2 = buatPdf("versi-2");

const baris = (page: Page, nomor: string) =>
  page.getByRole("row").filter({ has: page.getByRole("cell", { name: nomor, exact: true }) });

async function pilih(page: Page, benda: string, pilihan: string) {
  await page.getByRole("button", { name: `Options for ${benda}` }).click();
  await page.getByRole("link", { name: pilihan }).click();
}

async function simpanVersi(page: Page, nomor: string, tahun: string, berkas?: BerkasUji) {
  await page.goto(`${VERSI}/baru`);
  await page.getByLabel("Nomor versi").fill(nomor);
  await page.getByLabel("Tanggal", { exact: true }).fill("1");
  await page.getByLabel("Bulan").selectOption({ label: "Januari" });
  await page.getByLabel("Tahun").fill(tahun);
  if (berkas) await page.getByLabel(/^Berkas PDF/).setInputFiles(berkas);
  await page.getByRole("button", { name: "Save draft" }).click();
}

async function sahkan(page: Page, nomor: string) {
  await page.getByRole("link", { name: `Sahkan versi ${nomor}` }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Sahkan versi ${nomor}?`);
  await page.getByRole("button", { name: "Sahkan versi" }).click();
  await expect(page).toHaveURL(VERSI);
}

/** Versi yang bukan Draf hanya menawarkan Changes, dan catatan perubahannya hanya bisa dibaca. */
async function periksaTerkunci(page: Page, nomor: string) {
  await page.goto(VERSI);
  await page.getByRole("button", { name: `Options for ${nomor}` }).click();
  await expect(page.locator(".menu:popover-open").getByRole("link")).toHaveText(["Changes"]);
  await page.getByRole("link", { name: "Changes" }).click();
  await expect(page.getByText("Isi versi ini terkunci")).toBeVisible();
  await expect(page.getByRole("link", { name: "New change" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Options for change/ })).toHaveCount(0);
}

async function periksaBerkas(page: Page, berkas: BerkasUji, hasil: string) {
  await page.goto("/admin/verifikasi");
  await page.getByLabel("Berkas PDF").setInputFiles(berkas);
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("heading", { name: hasil })).toBeVisible();
}

test("kategori dibuat, diganti nama, dan dihapus; nama mirip ditolak (F-10)", async ({ page }) => {
  for (const nama of [KATEGORI, `Sementara ${KODE}`]) {
    await page.goto("/admin/kategori/baru");
    await page.getByLabel("Nama kategori").fill(nama);
    await page.getByRole("button", { name: "Create category" }).click();
    await expect(page).toHaveURL("/admin/kategori");
  }

  await page.goto("/admin/kategori/baru");
  await page.getByLabel("Nama kategori").fill(`  kategori   ${KODE.toUpperCase()} `);
  await page.getByRole("button", { name: "Create category" }).click();
  await expect(page.getByText("Kategori dengan nama serupa sudah ada")).toBeVisible();

  await page.goto("/admin/kategori");
  await pilih(page, `Sementara ${KODE}`, "Rename");
  await page.getByLabel("Nama kategori").fill(`Berganti ${KODE}`);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL("/admin/kategori");
  await pilih(page, `Berganti ${KODE}`, "Delete");
  await page.getByRole("button", { name: "Delete category" }).click();
  await expect(page).toHaveURL("/admin/kategori");
  await expect(page.getByText(`Berganti ${KODE}`)).toHaveCount(0);
});

test("regulasi dibuat dan versinya diunggah sebagai Draf; berkas bukan PDF ditolak (F-11, F-12)", async ({ page }) => {
  await page.goto("/admin/regulasi/baru");
  await page.getByLabel("Nama regulasi").fill(REGULASI);
  await page.getByLabel("Kategori").selectOption({ label: KATEGORI });
  await page.getByRole("button", { name: "Create regulation" }).click();
  await expect(page).toHaveURL("/admin/regulasi");

  await simpanVersi(page, "1.0", "2025", { ...PDF_1, buffer: Buffer.from("bukan PDF") });
  await expect(page.getByText("Berkas bukan PDF yang valid.")).toBeVisible();

  await simpanVersi(page, "1.0", "2025", PDF_1);
  await expect(page).toHaveURL(VERSI);
  await expect(baris(page, "1.0")).toContainText("Draf");
  await expect(baris(page, "1.0")).not.toContainText("Indeks:");
});

test("butir perubahan dicatat, diubah, dan dihapus selama versinya Draf (F-04)", async ({ page }) => {
  await page.goto(VERSI);
  await pilih(page, "1.0", "Changes");
  for (const butir of ["Batas SKS disesuaikan.", "Salah catat."]) {
    await page.getByRole("link", { name: "New change" }).click();
    await page.getByLabel("Deskripsi perubahan").fill(butir);
    await page.getByLabel("Sumber").selectOption({ label: "Changelog" });
    await page.getByRole("button", { name: "Add change" }).click();
    await expect(page.getByText(butir)).toBeVisible();
  }

  await pilih(page, "change 1", "Edit");
  await page.getByLabel("Halaman").fill("4");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changelog, hlm. 4")).toBeVisible();

  await pilih(page, "change 2", "Delete");
  await page.getByRole("button", { name: "Delete change" }).click();
  await expect(page.getByText("Batas SKS disesuaikan.")).toBeVisible();
  await expect(page.getByText("Salah catat.")).toHaveCount(0);
});

test("halaman untuk Draf rapi di semua lebar layar (N-02)", async ({ page }) => {
  await page.goto(VERSI);
  const sahkan = await page.getByRole("link", { name: "Sahkan versi 1.0" }).getAttribute("href");
  await periksaSemuaLebar(page);
  for (const halaman of ["sahkan", "batalkan", "hapus", "ubah", "perubahan"]) {
    await page.goto(sahkan!.replace(/sahkan$/, halaman));
    await periksaSemuaLebar(page);
  }
});

test("Draf tanpa berkas belum bisa disahkan, dan versi yang dibatalkan terkunci (F-13)", async ({ page }) => {
  await simpanVersi(page, "0.9", "2024");
  await expect(baris(page, "0.9").getByRole("link", { name: "Add file, 0.9" })).toBeVisible();
  await pilih(page, "0.9", "Batalkan versi");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Batalkan versi 0.9?");
  const batalkan = page.url();
  await page.goto(batalkan.replace(/batalkan$/, "sahkan"));
  await expect(page.getByText("Versi belum punya berkas PDF lengkap.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sahkan versi" })).toHaveCount(0);

  await page.goto(batalkan);
  await page.getByRole("button", { name: "Batalkan versi" }).click();
  await expect(baris(page, "0.9")).toContainText("Dibatalkan");
  await periksaTerkunci(page, "0.9");
});

test("versi yang disahkan masuk antrean indeks dan tidak bisa diubah atau dihapus (F-13, F-44)", async ({ page }) => {
  await page.goto(VERSI);
  await page.getByRole("button", { name: "Options for 1.0" }).click();
  const ubah = await page.getByRole("link", { name: "Edit" }).getAttribute("href");
  await page.keyboard.press("Escape");
  await sahkan(page, "1.0");
  await expect(baris(page, "1.0")).toContainText("Berlaku hari ini");
  await expect(baris(page, "1.0")).toContainText("Indeks: menunggu");

  await page.goto(ubah!);
  await expect(page.getByText("tidak dapat diubah")).toBeVisible();
  await page.goto(ubah!.replace(/ubah$/, "hapus"));
  await expect(page.getByText("tidak dapat dihapus")).toBeVisible();
  await periksaTerkunci(page, "1.0");
});

test("versi pengganti membuat versi lama Digantikan, dan pemeriksa berkas membedakannya (F-14, F-33)", async ({
  page,
}) => {
  await simpanVersi(page, "2.0", "2026", PDF_2);
  await sahkan(page, "2.0");
  await expect(baris(page, "1.0")).toContainText("Digantikan");
  await expect(baris(page, "2.0")).toContainText("Berlaku hari ini");

  await periksaBerkas(page, PDF_2, "Asli dan sah");
  await periksaBerkas(page, PDF_1, "Asli tetapi digantikan");
  await periksaBerkas(page, { ...PDF_2, buffer: Buffer.concat([PDF_2.buffer, Buffer.from(" ")]) }, "Tidak cocok");
});

test("unduhan sama persis dengan berkas yang disahkan, dan ditolak bila isi di disk berubah (F-05, F-30)", async ({
  page,
}) => {
  await page.goto(VERSI);
  const jalur = await page.getByRole("link", { name: /^Download PDF, 1\.0, / }).getAttribute("href");
  expect(PDF_1.buffer.equals(await (await page.request.get(jalur!)).body())).toBe(true);

  const folder = path.resolve(__dirname, "..", process.env.KYRION_STORAGE_DIR!);
  const berkas = readdirSync(folder)
    .map((nama) => path.join(folder, nama))
    .find((lokasi) => PDF_1.buffer.equals(readFileSync(lokasi)));
  appendFileSync(berkas!, " ");
  expect((await page.request.get(jalur!)).status()).toBe(500);
});

test("setiap langkah tercatat di log audit beserta pelaku dan waktu UTC (F-15)", async ({ page }) => {
  await page.goto("/admin/audit");
  const entri = page.getByRole("listitem").filter({ hasText: akunUji().admin.email }).filter({ hasText: "Waktu UTC" });
  for (const aksi of ["UNGGAH_BERKAS", "PENGESAHAN"]) {
    await expect(entri.filter({ hasText: REGULASI }).filter({ hasText: aksi })).toHaveCount(2);
  }
  await expect(entri.filter({ hasText: `Berganti ${KODE}` })).toContainText("PENGHAPUSAN");
});

test("Sivitas melihat versi yang berlaku, tanpa tautan unduh (F-01, F-02)", async ({ browser }) => {
  const sivitas = await browser.newContext({ storageState: berkasSesi("sivitasA") });
  const halaman = await sivitas.newPage();
  await halaman.goto(`/?kategori=kategori-${KODE}`);
  await expect(halaman.getByRole("article")).toHaveCount(1);
  await expect(halaman.getByRole("article")).toContainText("Versi 2.0 sejak 1 Januari 2026");
  await halaman.getByRole("link", { name: REGULASI }).click();
  await expect(halaman.getByRole("heading", { level: 1, name: REGULASI })).toBeVisible();
  await expect(halaman.getByRole("link", { name: /Download PDF/ })).toHaveCount(0);
  await sivitas.close();
});
