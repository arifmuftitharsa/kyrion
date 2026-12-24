// Dijalankan lewat tsx oleh tanya.spec.ts, supaya batas 3 pertanyaan per menit tidak terbawa ke uji berikutnya.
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
