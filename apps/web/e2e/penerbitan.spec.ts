import { randomUUID } from "node:crypto";
import { appendFileSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { akunUji } from "../tests/fixture";
import { berkasSesi } from "./sesi";

// Satu alur dari kategori baru sampai versi pengganti; tiap uji melanjutkan uji sebelumnya.
test.describe.configure({ mode: "serial" });
test.use({ storageState: berkasSesi("admin") });

// Unik per percobaan: percobaan ulang di CI memakai basis data yang sama.
const KODE = randomUUID().slice(0, 8);
const KATEGORI = `Kategori ${KODE}`;
const REGULASI = `Aturan ${KODE}`;
const VERSI = `/admin/regulasi/aturan-${KODE}/versi`;

// Satu halaman berpenanda (F-35). Isinya unik per run, supaya berkasnya bisa dicari lagi di folder penyimpanan.
function buatPdf(label: string) {
  const teks = `BT /F1 14 Tf 72 760 Td (DATA SINTETIS ${label} ${randomUUID()}) Tj ET`;
  const isi = `%PDF-1.4
1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj
2 0 obj <</Type /Pages /Kids [3 0 R] /Count 1>> endobj
3 0 obj <</Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R
  /Resources <</Font <</F1 <</Type /Font /Subtype /Type1 /BaseFont /Helvetica>>>>>>>> endobj
4 0 obj <</Length ${teks.length}>> stream
${teks}
endstream endobj
trailer <</Root 1 0 R>>
%%EOF
`;
  return { name: `${label}.pdf`, mimeType: "application/pdf", buffer: Buffer.from(isi) };
}
const PDF_1 = buatPdf("versi-1");
const PDF_2 = buatPdf("versi-2");

const baris = (page: Page, nomor: string) =>
  page.getByRole("row").filter({ has: page.getByRole("cell", { name: nomor, exact: true }) });

async function simpanVersi(page: Page, nomor: string, tahun: string, berkas: ReturnType<typeof buatPdf>) {
  await page.goto(`${VERSI}/baru`);
  await page.getByLabel("Nomor versi").fill(nomor);
  await page.getByLabel("Tanggal", { exact: true }).fill("1");
  await page.getByLabel("Bulan").selectOption({ label: "Januari" });
  await page.getByLabel("Tahun").fill(tahun);
  await page.getByLabel(/^Berkas PDF/).setInputFiles(berkas);
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
}

async function sahkan(page: Page, nomor: string) {
  await page.getByRole("link", { name: `Sahkan versi ${nomor}` }).click();
  await page.getByRole("button", { name: `Sahkan versi ${nomor}` }).click();
  await expect(page).toHaveURL(VERSI);
}

async function periksaBerkas(page: Page, berkas: ReturnType<typeof buatPdf>, hasil: string) {
  await page.goto("/admin/verifikasi");
  await page.getByLabel("Berkas PDF").setInputFiles(berkas);
  await page.getByRole("button", { name: "Periksa berkas" }).click();
  await expect(page.getByRole("heading", { name: `Hasil: ${hasil}` })).toBeVisible();
}

test("kategori dibuat, diganti nama, dan dihapus; nama mirip ditolak (F-10)", async ({ page }) => {
  for (const nama of [KATEGORI, `Sementara ${KODE}`]) {
    await page.goto("/admin/kategori/baru");
    await page.getByLabel("Nama kategori").fill(nama);
    await page.getByRole("button", { name: "Simpan" }).click();
    await expect(page).toHaveURL("/admin/kategori");
  }

  await page.goto("/admin/kategori/baru");
  await page.getByLabel("Nama kategori").fill(`  kategori   ${KODE.toUpperCase()} `);
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Kategori dengan nama serupa sudah ada")).toBeVisible();

  await page.goto(`/admin/kategori/sementara-${KODE}/ubah`);
  await page.getByLabel("Nama kategori").fill(`Berganti ${KODE}`);
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(page).toHaveURL("/admin/kategori");
  await page.goto(`/admin/kategori/berganti-${KODE}/hapus`);
  await page.getByRole("button", { name: `Hapus kategori Berganti ${KODE}` }).click();
  await expect(page).toHaveURL("/admin/kategori");
  await expect(page.getByText(`Berganti ${KODE}`)).toHaveCount(0);
});

test("regulasi dibuat dan versinya diunggah sebagai Draf; berkas bukan PDF ditolak (F-11, F-12)", async ({ page }) => {
  await page.goto("/admin/regulasi/baru");
  await page.getByLabel("Nama regulasi").fill(REGULASI);
  await page.getByLabel("Kategori").selectOption({ label: KATEGORI });
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page).toHaveURL("/admin/regulasi");

  await simpanVersi(page, "1.0", "2025", { ...PDF_1, buffer: Buffer.from("bukan PDF") });
  await expect(page.locator("#galat-berkas")).not.toBeEmpty();

  await simpanVersi(page, "1.0", "2025", PDF_1);
  await expect(page).toHaveURL(VERSI);
  await expect(baris(page, "1.0")).toContainText("Draf");
  await expect(baris(page, "1.0")).not.toContainText("Indeks:");
});

test("versi yang disahkan masuk antrean indeks dan tidak bisa diubah atau dihapus (F-13, F-44)", async ({ page }) => {
  await page.goto(VERSI);
  const ubah = await page.getByRole("link", { name: "Ubah versi 1.0" }).getAttribute("href");
  await sahkan(page, "1.0");
  await expect(baris(page, "1.0")).toContainText("Sah");
  await expect(baris(page, "1.0")).toContainText("Indeks: menunggu");

  await page.goto(ubah!);
  await expect(page.getByText("tidak dapat diubah")).toBeVisible();
  await page.goto(ubah!.replace(/ubah$/, "hapus"));
  await expect(page.getByText("tidak dapat dihapus")).toBeVisible();
});

test("versi pengganti membuat versi lama Digantikan, dan pemeriksa berkas membedakannya (F-14, F-33)", async ({
  page,
}) => {
  await simpanVersi(page, "2.0", "2026", PDF_2);
  await sahkan(page, "2.0");
  await expect(baris(page, "1.0")).toContainText("Digantikan");
  await expect(baris(page, "2.0")).toContainText("Sah");

  await periksaBerkas(page, PDF_2, "Asli dan sah");
  await periksaBerkas(page, PDF_1, "Asli tetapi digantikan");
  await periksaBerkas(page, { ...PDF_2, buffer: Buffer.concat([PDF_2.buffer, Buffer.from(" ")]) }, "Tidak cocok");
});

test("unduhan sama persis dengan berkas yang disahkan, dan ditolak bila isi di disk berubah (F-05, F-30)", async ({
  page,
}) => {
  await page.goto(VERSI);
  const jalur = await page.getByRole("link", { name: "Unduh PDF versi 1.0" }).getAttribute("href");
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
  const entri = page.getByRole("row").filter({ hasText: akunUji().admin.email }).filter({ hasText: / UTC/ });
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
