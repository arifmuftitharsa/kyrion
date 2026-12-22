// Dijalankan lewat tsx oleh auth.setup.ts. Argumen: email dan HASH OTP (bukan OTP-nya).
import { prismaUji } from "../tests/prisma-uji";

async function main() {
  const [email, hash] = process.argv.slice(2);
  if (!email || !hash) throw new Error("Argumen: <email> <hash>");
  const prisma = prismaUji();
  // Format better-auth 1.7.22 (plugins/email-otp): value "<hash>:<percobaan gagal>".
  const identifier = `sign-in-otp-${email}`;
  const expiresAt = new Date(Date.now() + 5 * 60_000);
  try {
    await prisma.$transaction([
      prisma.verification.deleteMany({ where: { identifier } }),
      prisma.verification.create({ data: { identifier, value: `${hash}:0`, expiresAt } }),
    ]);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("tulis-otp gagal:", error instanceof Error ? error.message : "galat tidak dikenal");
  process.exitCode = 1;
});
