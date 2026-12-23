import { emailOTP } from "better-auth/plugins/email-otp";
import { describe, expect, it, vi } from "vitest";
import { getAuth } from "./index";

vi.mock("server-only", () => ({}));
vi.mock("./konfigurasi", () => ({
  bacaKonfigurasiAuth: () => ({ BETTER_AUTH_SECRET: "x".repeat(32), BETTER_AUTH_URL: "http://localhost:3000" }),
}));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => ({}) }));
vi.mock("better-auth/plugins/email-otp", async (asli) => {
  const modul = await asli<typeof import("better-auth/plugins/email-otp")>();
  return { emailOTP: vi.fn(modul.emailOTP) };
});

describe("konfigurasi OTP", () => {
  it("panjang kode 8 digit", () => {
    getAuth();
    expect(emailOTP).toHaveBeenCalledWith(expect.objectContaining({ otpLength: 8 }));
  });
});
