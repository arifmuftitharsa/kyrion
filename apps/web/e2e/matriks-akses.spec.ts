import { expect, test } from "@playwright/test";
import { percakapanUji, regulasiUji } from "../tests/fixture";
import { berkasSesi } from "./sesi";

const { slug, versi, category } = regulasiUji();
const { milikA, milikB } = percakapanUji();

const REGULASI = `/admin/regulasi/${slug}`;
const VERSI = `${REGULASI}/versi/${versi.berlaku.id}`;
const PERUBAHAN = `${VERSI}/perubahan`;
const API_KATEGORI = `/api/v1/categories/${category.id}`;
const API_REGULASI = `/api/v1/regulations/${slug}`;
const ID_TIDAK_ADA = "00000000-0000-4000-8000-000000000999";

const PEMINTA = [undefined, "sivitasA", "sivitasB", "admin"] as const;

/** [metode, jalur, tanpa login, Sivitas A (pemilik milikA), Sivitas B, Admin] */
type Baris = [string, string, number, number, number, number];

const halamanAdmin = (jalur: string, admin = 200): Baris => ["GET", jalur, 307, 404, 404, admin];

// Permintaan tulis sengaja tidak sah (isi kosong, kategori berisi regulasi, versi tidak ada),
// jadi Admin yang lolos penjaga pun tidak mengubah data.
const MATRIKS: Baris[] = [
  ["GET", "/", 307, 200, 200, 200],
  ["GET", `/regulasi/${slug}`, 307, 200, 200, 200],
  ["GET", "/akun/sesi", 307, 200, 200, 200],
  ["GET", "/tanya", 307, 200, 200, 200],
  ["GET", `/tanya/${milikA.id}`, 307, 200, 404, 404],

  halamanAdmin("/admin/audit"),
  halamanAdmin("/admin/kategori"),
  halamanAdmin("/admin/kategori/baru"),
  halamanAdmin(`/admin/kategori/${category.slug}/ubah`),
  halamanAdmin(`/admin/kategori/${category.slug}/hapus`),
  halamanAdmin("/admin/percakapan"),
  halamanAdmin(`/admin/percakapan/${milikA.id}`),
  halamanAdmin("/admin/regulasi"),
  halamanAdmin("/admin/regulasi/baru"),
  halamanAdmin(`${REGULASI}/ubah`),
  halamanAdmin(`${REGULASI}/hapus`),
  halamanAdmin(`${REGULASI}/versi`),
  halamanAdmin(`${REGULASI}/versi/baru`),
  halamanAdmin(`${VERSI}/ubah`),
  halamanAdmin(`${VERSI}/hapus`),
  halamanAdmin(`${VERSI}/sahkan`),
  halamanAdmin(`${VERSI}/batalkan`),
  halamanAdmin(PERUBAHAN),
  halamanAdmin(`${PERUBAHAN}/baru`),
  halamanAdmin(`${PERUBAHAN}/${ID_TIDAK_ADA}/ubah`, 404),
  halamanAdmin(`${PERUBAHAN}/${ID_TIDAK_ADA}/hapus`, 404),
  halamanAdmin("/admin/verifikasi"),
  ["GET", `${VERSI}/berkas`, 307, 403, 403, 404],

  ["GET", "/api/v1/regulations", 401, 200, 200, 200],
  ["GET", API_REGULASI, 401, 200, 200, 200],
  ["GET", `${API_REGULASI}/current-version`, 401, 200, 200, 200],
  ["POST", `${API_REGULASI}/versions/${ID_TIDAK_ADA}/approval`, 401, 403, 403, 404],
  ["GET", `${API_KATEGORI}/regulations`, 401, 200, 200, 200],
  ["GET", "/api/v1/categories", 401, 403, 403, 200],
  ["POST", "/api/v1/categories", 401, 403, 403, 422],
  ["GET", API_KATEGORI, 401, 403, 403, 200],
  ["PATCH", API_KATEGORI, 401, 403, 403, 422],
  ["DELETE", API_KATEGORI, 401, 403, 403, 409],
  ["GET", "/api/v1/sessions", 401, 200, 200, 200],
  ["DELETE", `/api/v1/sessions/${ID_TIDAK_ADA}`, 401, 404, 404, 404],

  // Sengaja terbuka tanpa login. Tidak ada data yang dikembalikan, dan metrik yang tidak sah ditolak.
  ["GET", "/api/health", 200, 200, 200, 200],
  ["POST", "/api/v1/vitals", 422, 422, 422, 422],
];

test.describe("matriks akses (docs/keamanan.md bagian 2)", () => {
  for (const [metode, jalur, ...harapan] of MATRIKS) {
    test(`${metode} ${jalur}`, async ({ playwright, baseURL }) => {
      const status: number[] = [];
      for (const akun of PEMINTA) {
        const konteks = await playwright.request.newContext({ baseURL, storageState: akun && berkasSesi(akun) });
        const tulis = metode !== "GET";
        const respons = await konteks.fetch(jalur, {
          method: metode,
          maxRedirects: 0,
          ...(tulis && { headers: { origin: baseURL! }, data: {} }),
        });
        status.push(respons.status());
        await konteks.dispose();
      }
      expect(status).toEqual(harapan);
    });
  }

  for (const [metode, jalur] of MATRIKS.filter(([m]) => m !== "GET")) {
    test(`${metode} ${jalur} tanpa header Origin ditolak, juga untuk Admin`, async ({ playwright, baseURL }) => {
      const admin = await playwright.request.newContext({ baseURL, storageState: berkasSesi("admin") });
      expect((await admin.fetch(jalur, { method: metode, data: {} })).status()).toBe(403);
      await admin.dispose();
    });
  }
});

test("Sivitas B tidak bisa menghapus percakapan A dengan mengganti ID di permintaan (F-22)", async ({
  browser,
  playwright,
  baseURL,
}) => {
  const b = await browser.newContext({ baseURL, storageState: berkasSesi("sivitasB") });
  const halaman = await b.newPage();
  await halaman.goto("/tanya");

  let idTerganti = false;
  await halaman.route("**/tanya", (rute) => {
    const isi = rute.request().postData();
    if (rute.request().method() !== "POST" || !isi?.includes(milikB.id)) return rute.continue();
    idTerganti = true;
    return rute.continue({ postData: isi.replaceAll(milikB.id, milikA.id) });
  });
  await halaman.getByRole("button", { name: `Options for ${milikB.title}` }).click();
  await halaman.getByRole("button", { name: "Delete chat" }).click();
  await halaman.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(halaman.getByText("Percakapan tidak dapat dihapus.")).toBeVisible();
  expect(idTerganti).toBe(true);
  await b.close();

  const a = await playwright.request.newContext({ baseURL, storageState: berkasSesi("sivitasA") });
  expect((await a.get(`/tanya/${milikA.id}`)).status()).toBe(200);
  await a.dispose();
});

// Ditaruh terakhir: sesi Sivitas B tidak bisa dipakai lagi sesudah uji ini.
test("sesi yang dicabut langsung tidak berlaku (F-20)", async ({ browser, playwright, baseURL }) => {
  const opsi = { baseURL, storageState: berkasSesi("sivitasB") };
  const peramban = await browser.newContext(opsi);
  const halamanTerbuka = await peramban.newPage();
  await halamanTerbuka.goto("/");

  const pencabut = await playwright.request.newContext(opsi);
  const { data } = await (await pencabut.get("/api/v1/sessions")).json();
  const { id } = data.find((sesi: { current: boolean }) => sesi.current);
  const hapus = await pencabut.delete(`/api/v1/sessions/${id}`, { headers: { origin: baseURL! } });
  expect(hapus.status()).toBe(204);

  // Konteks baru masih membawa cookie lama, jadi penolakannya pasti datang dari server.
  const cookieLama = await playwright.request.newContext(opsi);
  expect((await cookieLama.get("/api/v1/sessions")).status()).toBe(401);
  await pencabut.dispose();
  await cookieLama.dispose();

  // Halaman yang masih terbuka: langkah berikutnya berakhir di halaman masuk, tanpa menu pengguna lama.
  await halamanTerbuka.getByRole("link", { name: "New chat" }).click();
  await expect(halamanTerbuka.getByLabel("Email kampus")).toBeVisible();
  await expect(halamanTerbuka.getByRole("navigation", { name: "Main" })).toBeHidden();
  await peramban.close();
});
