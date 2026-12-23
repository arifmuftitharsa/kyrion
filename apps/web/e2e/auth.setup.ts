import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import path from "node:path";
import { expect, test as setup } from "@playwright/test";
import { hashOtp, turunkanKunciOtp } from "../lib/auth/otp";
import { PANJANG_OTP } from "../lib/auth/panjang-otp";
import { akunUji } from "../tests/fixture";

const akar = path.join(__dirname, "..");

// Tiga login = tepat batas 3 per 60 detik; percobaan ulang akan dijawab 429.
setup.describe.configure({ retries: 0 });
// Trace merekam badan permintaan (OTP) dan cookie.
setup.use({ trace: "off" });

for (const [kunci, akun] of Object.entries(akunUji())) {
  setup(`login ${akun.name}`, async ({ request, baseURL }) => {
    const rahasia = process.env.BETTER_AUTH_SECRET;
    if (!rahasia) throw new Error("BETTER_AUTH_SECRET kosong");
    const otp = String(randomInt(10 ** PANJANG_OTP)).padStart(PANJANG_OTP, "0");
    const hash = hashOtp(turunkanKunciOtp(rahasia), otp);
    execFileSync(process.execPath, [require.resolve("tsx/cli"), "e2e/tulis-otp.ts", akun.email, hash], {
      cwd: akar,
      stdio: "inherit",
    });

    const login = await request.post("/api/auth/sign-in/email-otp", {
      headers: { origin: baseURL! },
      data: { email: akun.email, otp },
    });
    expect(login.status()).toBe(200);
    // Id harus sama: endpoint membuat akun baru bila seed belum jalan.
    expect((await login.json()).user.id).toBe(akun.id);

    const sesi = await request.get("/api/v1/sessions");
    expect(sesi.status()).toBe(200);
    expect((await sesi.json()).data).toContainEqual(expect.objectContaining({ current: true }));

    await request.storageState({ path: path.join(akar, `playwright/.auth/${kunci}.json`) });
  });
}
