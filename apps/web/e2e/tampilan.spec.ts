import { test } from "@playwright/test";
import { regulasiUji } from "../tests/fixture";
import { periksaSemuaLebar } from "./periksa-tampilan";
import { berkasSesi, type Akun } from "./sesi";

const REGULASI = `/regulasi/${regulasiUji().slug}`;

/** Halaman yang sudah memakai tampilan baru, menurut siapa yang membukanya. */
const HALAMAN: [Akun | undefined, string[]][] = [
  [undefined, ["/masuk"]],
  ["sivitasA", ["/", "/?cari=tidak+ada", REGULASI, "/akun/sesi", "/tidak-ada"]],
  ["admin", [REGULASI, `${REGULASI}?dari=&ke=#banding`]],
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
