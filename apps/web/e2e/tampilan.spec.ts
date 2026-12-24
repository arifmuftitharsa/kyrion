import { test } from "@playwright/test";
import { percakapanUji, regulasiUji } from "../tests/fixture";
import { periksaSemuaLebar } from "./periksa-tampilan";
import { berkasSesi, type Akun } from "./sesi";

const { slug, versi, category } = regulasiUji();
const { milikA } = percakapanUji();
const REGULASI = `/regulasi/${slug}`;
const KELOLA = `/admin/regulasi/${slug}`;
const KATEGORI = `/admin/kategori/${category.slug}`;
const VERSI = `${KELOLA}/versi/${versi.berlaku.id}`;

/** Semua halaman menurut siapa yang membukanya. Halaman untuk Draf diperiksa di penerbitan.spec.ts. */
const HALAMAN: [Akun | undefined, string[]][] = [
  [undefined, ["/masuk"]],
  ["sivitasA", ["/", "/?cari=tidak+ada", REGULASI, "/tanya", `/tanya/${milikA.id}`, "/akun/sesi", "/tidak-ada"]],
  [
    "admin",
    [
      REGULASI,
      `${REGULASI}?dari=&ke=#banding`,
      "/admin/regulasi",
      "/admin/regulasi/baru",
      `${KELOLA}/ubah`,
      `${KELOLA}/hapus`,
      `${KELOLA}/versi`,
      `${KELOLA}/versi/baru`,
      `${VERSI}/ubah`,
      `${VERSI}/hapus`,
      `${VERSI}/sahkan`,
      `${VERSI}/batalkan`,
      `${VERSI}/perubahan`,
      `${VERSI}/perubahan/baru`,
      "/admin/kategori",
      "/admin/kategori/baru",
      `${KATEGORI}/ubah`,
      `${KATEGORI}/hapus`,
      "/admin/verifikasi",
      "/admin/percakapan",
      `/admin/percakapan/${milikA.id}`,
      "/admin/audit",
    ],
  ],
];

for (const [akun, daftar] of HALAMAN) {
  test.describe(akun ?? "tamu", () => {
    test.use({ storageState: akun && berkasSesi(akun) });

    for (const jalur of daftar) {
      test(`${jalur} rapi di semua lebar layar (N-02)`, async ({ page }) => {
        await page.goto(jalur);
        await periksaSemuaLebar(page);
      });
    }
  });
}
