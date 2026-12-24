import { execFileSync } from "node:child_process";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { periksaSemuaLebar } from "./periksa-tampilan";
import { berkasSesi } from "./sesi";

test.use({ storageState: berkasSesi("sivitasA") });

// Jawabannya datang dari asisten-tiruan.ts, ditentukan kata di pertanyaan.
const CUTI = "Apa syarat cuti akademik?";

const kotak = (page: Page) => page.getByLabel("Pertanyaan", { exact: true });
const tombolKirim = (page: Page) => page.getByRole("button", { name: "Send" });
const jawaban = (page: Page) => page.getByRole("article", { name: "Jawaban asisten" });
const panel = (page: Page) => page.getByRole("navigation", { name: "Main" });
const diRiwayat = (page: Page, judul: string) => panel(page).getByRole("link", { name: judul, exact: true });

async function kirim(page: Page, pertanyaan: string) {
  await kotak(page).fill(pertanyaan);
  await tombolKirim(page).click();
}

/** Menahan jawaban server sampai fungsi yang dikembalikan dipanggil. */
async function tahanJawaban(page: Page) {
  let lepaskan = () => {};
  const tertahan = new Promise<void>((selesai) => (lepaskan = selesai));
  await page.route("**/tanya**", async (rute) => {
    if (rute.request().method() === "POST") await tertahan;
    await rute.continue();
  });
  return lepaskan;
}

test.beforeEach(() => {
  execFileSync(process.execPath, [require.resolve("tsx/cli"), "e2e/hapus-percobaan.ts"], {
    cwd: path.join(__dirname, ".."),
    stdio: "inherit",
  });
});

test("percakapan baru: jawaban tampil sekali beserta sumbernya, dan masuk riwayat (F-40, F-43)", async ({ page }) => {
  await page.goto("/tanya");
  const lepaskan = await tahanJawaban(page);
  await page.getByRole("button", { name: CUTI }).click();
  await expect(page.getByText("Mencari di regulasi yang berlaku…")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(CUTI);
  lepaskan();

  await expect(jawaban(page)).toContainText("Prosedur Cuti Akademik");
  await expect(jawaban(page).getByText(/^Versi 2026, Pasal/)).toHaveText([
    "Versi 2026, Pasal 4 Syarat Pengajuan",
    "Versi 2026, Pasal 6 Batas Waktu",
  ]);
  await expect(page).toHaveURL("/tanya");
  await expect(diRiwayat(page, CUTI)).toHaveAttribute("aria-current", "page");
  await expect(diRiwayat(page, "New chat")).not.toHaveAttribute("aria-current");

  // Dibuka lagi dari riwayat lalu dilanjutkan: server merender ulang halaman ini bersama giliran barunya.
  await diRiwayat(page, CUTI).click();
  await expect(page).toHaveURL(/\/tanya\/[0-9a-f-]{36}$/);
  await expect(jawaban(page)).toHaveCount(1);
  await kirim(page, "Kalau dua semester berturut-turut?");
  await expect(jawaban(page)).toHaveCount(2);
  await expect(page.getByText("Kalau dua semester berturut-turut?")).toHaveCount(1);

  await diRiwayat(page, "New chat").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tanya aturan yang berlaku hari ini");
});

test("New chat mengosongkan layar juga saat percakapannya masih beralamat /tanya", async ({ page }) => {
  await page.goto("/tanya");
  await kirim(page, "Berapa lama pengajuannya?");
  await expect(jawaban(page)).toHaveCount(1);
  await diRiwayat(page, "New chat").click();
  await expect(jawaban(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tanya aturan yang berlaku hari ini");
});

test("asisten meminta tanggal: pertanyaannya kembali ke kotak untuk dilengkapi (F-46)", async ({ page }) => {
  const pertanyaan = "Aturan cuti yang dulu bagaimana?";
  await page.goto("/tanya");
  await kirim(page, pertanyaan);
  // Tanggal tanpa pertanyaannya tidak bisa dicari, jadi kotaknya tidak boleh kosong.
  await expect(kotak(page)).toHaveValue(pertanyaan);

  await page.getByRole("button", { name: "Saya tulis tanggal lengkap" }).click();
  await expect(kotak(page)).toBeFocused();
  await page.keyboard.type(" 1 Maret 2024");
  await page.keyboard.press("Enter");

  await expect(page.getByText(`${pertanyaan} 1 Maret 2024`)).toBeVisible();
  await expect(jawaban(page).last()).toContainText("per tanggal 1 Maret 2024");
  await expect(kotak(page)).toHaveValue("");
  await expect(page.getByRole("button", { name: "Saya tulis tanggal lengkap" })).toHaveCount(0);
});

test("asisten menawarkan pilihan: yang diklik dikirim bersama pertanyaan asalnya (F-46)", async ({ page }) => {
  await page.goto("/tanya");
  await kirim(page, "Aturan cuti 2023/2024 bagaimana?");
  await page.getByRole("button", { name: "Akhir 2023/2024 (31 Juli 2024)" }).click();
  await expect(jawaban(page).last()).toContainText("per tanggal 31 Juli 2024");
});

test("asisten mati: pertanyaan tidak hilang, laju tetap dibatasi, halaman lain tetap jalan (F-45, N-11)", async ({
  page,
}) => {
  const pertanyaan = "Kalau asisten mati bagaimana?";
  await page.goto("/tanya");
  await kotak(page).fill(pertanyaan);

  for (let i = 0; i < 3; i += 1) {
    await tombolKirim(page).click();
    await expect(kotak(page)).toHaveValue(pertanyaan);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Asisten sedang tidak tersedia. Coba lagi nanti.");
  }
  await tombolKirim(page).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Batas pertanyaan tercapai. Coba lagi dalam");

  expect((await page.goto("/"))?.status()).toBe(200);
});

test("gagal: yang diketik sambil menunggu tetap ada di bawah pertanyaannya", async ({ page }) => {
  await page.goto("/tanya");
  const lepaskan = await tahanJawaban(page);
  await kirim(page, "Kalau asisten mati bagaimana?");
  await expect(kotak(page)).toHaveValue("");
  await kotak(page).fill("Lalu untuk magang?");
  lepaskan();
  await expect(kotak(page)).toHaveValue("Kalau asisten mati bagaimana?\nLalu untuk magang?");
});

test("setelah dijawab, pertanyaan terakhir berada di atas layar supaya jawabannya dibaca dari awal", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto("/tanya");
  await kirim(page, CUTI);
  await expect(jawaban(page)).toHaveCount(1);
  await kirim(page, "Kalau dua semester berturut-turut?");
  await expect(jawaban(page)).toHaveCount(2);

  const atas = async () => (await page.getByText("Kalau dua semester berturut-turut?").boundingBox())!.y;
  await expect.poll(atas).toBeLessThan(120);
  // Tidak tertutup judul yang menempel di atas (56 px).
  expect(await atas()).toBeGreaterThanOrEqual(56);
});

test.describe("kotak tulis", () => {
  test("di laptop Enter mengirim dan Shift+Enter membuat baris baru", async ({ page }) => {
    await page.goto("/tanya");
    await kotak(page).fill("Baris satu");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("baris dua");
    await expect(kotak(page)).toHaveValue("Baris satu\nbaris dua");
    await page.keyboard.press("Enter");
    await expect(jawaban(page)).toHaveCount(1);
    // Langsung bisa mengetik pertanyaan berikutnya.
    await expect(kotak(page)).toBeFocused();
  });

  test("tanpa isi tidak mengirim apa-apa", async ({ page }) => {
    await page.goto("/tanya");
    await kirim(page, "   ");
    await expect(kotak(page)).toBeFocused();
    await expect(page.getByText("Mencari di regulasi yang berlaku…")).toHaveCount(0);
  });

  test.describe("di HP", () => {
    test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

    test("Enter membuat baris baru, dan keyboard ditutup setelah dikirim", async ({ page }) => {
      await page.goto("/tanya");
      await kotak(page).fill("Baris satu");
      await page.keyboard.press("Enter");
      await page.keyboard.type("baris dua");
      await expect(kotak(page)).toHaveValue("Baris satu\nbaris dua");
      // Lewat skrip, supaya fokusnya tidak ikut pindah: begitulah Safari di iPhone saat tombol diketuk.
      await tombolKirim(page).evaluate((tombol: HTMLElement) => tombol.click());
      await expect(jawaban(page)).toHaveCount(1);
      await expect(kotak(page)).not.toBeFocused();
    });

    // Koneksi lambat: halaman sudah terlihat sebelum JavaScript-nya datang.
    test("dikirim sebelum JavaScript siap: pertanyaannya tetap ada, lalu bisa dikirim", async ({ page }) => {
      let lepaskan = () => {};
      const tertahan = new Promise<void>((selesai) => (lepaskan = selesai));
      await page.route("**/*.js", async (rute) => {
        await tertahan;
        await rute.continue();
      });
      await page.goto("/tanya", { waitUntil: "commit" });
      await kirim(page, CUTI);
      await expect(page).toHaveURL("/tanya");
      await expect(kotak(page)).toHaveValue(CUTI);

      lepaskan();
      await page.waitForLoadState("networkidle");
      await expect(kotak(page)).toHaveValue(CUTI);
      await tombolKirim(page).tap();
      await expect(jawaban(page)).toHaveCount(1);
    });
  });
});

test.describe("hapus percakapan (F-43)", () => {
  const menu = (page: Page, judul: string) => panel(page).getByRole("button", { name: `Options for ${judul}` });
  const dialog = (page: Page) => page.getByRole("dialog", { name: "Delete chat?" });

  async function bukaDialog(page: Page, judul: string) {
    await menu(page, judul).click();
    await page.getByRole("button", { name: "Delete chat" }).click();
    await expect(dialog(page)).toContainText("Admin tetap dapat membacanya.");
  }

  /** Percakapan baru dengan judul yang tidak dipakai uji lain. */
  async function buat(page: Page, judul: string) {
    await page.goto("/tanya");
    await kirim(page, judul);
    await expect(diRiwayat(page, judul)).toBeVisible();
  }

  test("Cancel dan Esc tidak menghapus, dan fokus kembali ke titik tiganya", async ({ page }) => {
    const judul = "Hapus nanti saja";
    await buat(page, judul);
    for (const tutup of [
      () => dialog(page).getByRole("button", { name: "Cancel" }).click(),
      () => page.keyboard.press("Escape"),
      () => page.mouse.click(5, 5),
    ]) {
      await bukaDialog(page, judul);
      await expect(dialog(page).getByRole("button", { name: "Cancel" })).toBeFocused();
      await tutup();
      await expect(dialog(page)).toHaveCount(0);
      await expect(menu(page, judul)).toBeFocused();
    }
    await expect(diRiwayat(page, judul)).toBeVisible();
  });

  test("dari halaman lain: hilang dari riwayat dan halamannya tetap", async ({ page }) => {
    const judul = "Hapus dari halaman regulasi";
    await buat(page, judul);
    await page.goto("/");
    await bukaDialog(page, judul);
    await dialog(page).getByRole("button", { name: "Delete" }).click();
    await expect(diRiwayat(page, judul)).toHaveCount(0);
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Regulations");
  });

  test("yang sedang tampil: kembali ke New chat yang kosong, juga saat beralamat /tanya", async ({ page }) => {
    const judul = "Hapus yang baru dibuat";
    await buat(page, judul);
    await bukaDialog(page, judul);
    await dialog(page).getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tanya aturan yang berlaku hari ini");
    await expect(diRiwayat(page, judul)).toHaveCount(0);
  });

  test("yang sedang tampil lewat alamatnya sendiri: tanpa kedipan halaman tidak ditemukan", async ({ page }) => {
    const judul = "Hapus yang dibuka lagi";
    await buat(page, judul);
    await diRiwayat(page, judul).click();
    await expect(page).toHaveURL(/\/tanya\/[0-9a-f-]{36}$/);

    const judulTerlihat: string[] = [];
    await page.exposeFunction("catatJudul", (teks: string) => judulTerlihat.push(teks));
    await page.evaluate(() => {
      const catat = (window as unknown as { catatJudul: (teks: string) => void }).catatJudul;
      new MutationObserver(() => catat(document.querySelector("h1")?.textContent ?? "")).observe(document.body, {
        childList: true,
        subtree: true,
      });
    });
    // Halaman berikutnya diperlambat supaya kedipan, bila ada, sempat tampil.
    await page.route("**/tanya", async (rute) => {
      if (rute.request().isNavigationRequest()) await new Promise((selesai) => setTimeout(selesai, 600));
      await rute.continue();
    });
    await bukaDialog(page, judul);
    await dialog(page).getByRole("button", { name: "Delete" }).click();
    await expect(page).toHaveURL("/tanya");
    await expect(diRiwayat(page, judul)).toHaveCount(0);
    expect(new Set(judulTerlihat)).toEqual(new Set([judul]));
  });
});

test("jawaban, pilihan, dan pemberitahuannya rapi di semua lebar layar (N-02)", async ({ page }) => {
  await page.goto("/tanya");
  await kirim(page, "Beda cuti dan magang?");
  await expect(jawaban(page)).toContainText("belum tersedia untuk dicari: Pedoman Magang Mahasiswa.");
  await kirim(page, "Aturan cuti 2023/2024 bagaimana?");
  await expect(page.getByRole("button", { name: "Hari ini" })).toBeVisible();
  await periksaSemuaLebar(page);
});
