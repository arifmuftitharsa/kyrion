import { expect, test, type APIRequestContext, type PlaywrightWorkerArgs } from "@playwright/test";
import { regulasiUji } from "../tests/fixture";
import { berkasSesi, type Akun } from "./sesi";

const sebagai = (playwright: PlaywrightWorkerArgs["playwright"], baseURL: string, akun: Akun) =>
  playwright.request.newContext({ baseURL, storageState: berkasSesi(akun) });

// Isi dicocokkan persis: field tambahan berarti ada data yang ikut terkirim.
const masalah = (jenis: string, status: number, title: string, detail: string, instance: string) => ({
  type: `/problems/${jenis}`,
  title,
  status,
  detail,
  instance,
});

// ID versi yang tidak ada: admin lolos pemeriksaan peran tanpa menulis apa pun.
const JALUR_SAH = `/api/v1/regulations/${regulasiUji().slug}/versions/00000000-0000-4000-8000-000000000999/approval`;

async function idSesiSaatIni(konteks: APIRequestContext): Promise<string> {
  const respons = await konteks.get("/api/v1/sessions");
  expect(respons.status()).toBe(200);
  const { data } = (await respons.json()) as { data: { id: string; current: boolean }[] };
  const sesi = data.find((s) => s.current);
  if (!sesi) throw new Error("Sesi saat ini tidak ada di daftar");
  return sesi.id;
}

test.describe("tanpa login", () => {
  test("GET /api/v1/regulations dijawab 401 tanpa data", async ({ request }) => {
    const respons = await request.get("/api/v1/regulations");
    expect(respons.status()).toBe(401);
    expect(await respons.json()).toEqual(
      masalah("unauthenticated", 401, "Belum masuk", "Perlu masuk.", "/api/v1/regulations"),
    );
  });

  test("halaman admin dialihkan 307 ke /masuk tanpa isi halaman", async ({ request, baseURL }) => {
    const respons = await request.get("/admin/regulasi", { maxRedirects: 0 });
    expect(respons.status()).toBe(307);
    expect(new URL(respons.headers().location, baseURL).pathname).toBe("/masuk");
    expect(await respons.text()).not.toContain(regulasiUji().name);
  });

  test("email di luar domain kampus tidak mendapat kode (F-20)", async ({ request, baseURL }) => {
    for (const email of ["uji@gmail.com", "uji@student.universitaspertamina.ac.id.evil.example"]) {
      const respons = await request.post("/api/auth/email-otp/send-verification-otp", {
        headers: { origin: baseURL! },
        data: { email, type: "sign-in" },
      });
      expect(respons.status()).toBe(400);
      expect((await respons.json()).code).toBe("EMAIL_BUKAN_KAMPUS");
    }
  });

  test("percobaan login dibatasi lajunya (F-20)", async ({ request, baseURL }) => {
    const status: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      const respons = await request.post("/api/auth/sign-in/email-otp", {
        headers: { origin: baseURL! },
        data: { email: "uji@student.universitaspertamina.ac.id", otp: "00000000" },
      });
      status.push(respons.status());
    }
    expect(status.at(-1)).toBe(429);
  });
});

test.describe("endpoint pengesahan", () => {
  test("Sivitas dijawab 403 karena peran", async ({ playwright, baseURL }) => {
    const sivitas = await sebagai(playwright, baseURL!, "sivitasA");
    const respons = await sivitas.post(JALUR_SAH, { headers: { origin: baseURL! } });
    expect(respons.status()).toBe(403);
    expect(await respons.json()).toEqual(masalah("forbidden", 403, "Tidak berwenang", "Tidak diizinkan.", JALUR_SAH));
    await sivitas.dispose();
  });

  test("kontrol positif: admin melewati pemeriksaan peran", async ({ playwright, baseURL }) => {
    const admin = await sebagai(playwright, baseURL!, "admin");
    const respons = await admin.post(JALUR_SAH, { headers: { origin: baseURL! } });
    expect(respons.status()).toBe(404);
    expect(await respons.json()).toEqual(
      masalah("not-found", 404, "Tidak ditemukan", "Versi tidak ditemukan.", JALUR_SAH),
    );
    await admin.dispose();
  });
});

test("Sivitas A tidak bisa mencabut sesi Sivitas B", async ({ playwright, baseURL }) => {
  const a = await sebagai(playwright, baseURL!, "sivitasA");
  const b = await sebagai(playwright, baseURL!, "sivitasB");
  const idB = await idSesiSaatIni(b);
  expect(await idSesiSaatIni(a)).not.toBe(idB);

  const jalur = `/api/v1/sessions/${idB}`;
  const respons = await a.delete(jalur, { headers: { origin: baseURL! } });
  expect(respons.status()).toBe(404);
  expect(await respons.json()).toEqual(
    masalah("not-found", 404, "Tidak ditemukan", "Sesi tidak ditemukan.", jalur),
  );

  // Sesi B masih ada dan cookie-nya masih berlaku.
  expect(await idSesiSaatIni(b)).toBe(idB);
  await a.dispose();
  await b.dispose();
});
