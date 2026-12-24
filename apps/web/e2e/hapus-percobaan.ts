// Dijalankan lewat tsx oleh percobaan.ts, karena Playwright tidak bisa memuat Prisma.
import { prismaUji } from "../tests/prisma-uji";

async function main() {
  const prisma = prismaUji();
  try {
    await prisma.percobaanTanya.deleteMany();
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("hapus-percobaan gagal:", error instanceof Error ? error.message : "galat tidak dikenal");
  process.exitCode = 1;
});
