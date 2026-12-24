// Seed database uji (dipanggil db:uji). DATA SINTETIS dari tests/fixture.ts.
import { akunUji, percakapanUji, regulasiUji } from "../tests/fixture";
import { prismaUji } from "../tests/prisma-uji";

const prisma = prismaUji();

async function main() {
  const { category, versi, ...regulasi } = regulasiUji();
  const versions = Object.values(versi).map((v) => ({ ...v, effectiveDate: new Date(v.effectiveDate) }));
  await prisma.$transaction([
    prisma.user.createMany({ data: Object.values(akunUji()) }),
    prisma.conversation.createMany({ data: Object.values(percakapanUji()) }),
    prisma.category.create({
      data: { ...category, regulations: { create: { ...regulasi, versions: { create: versions } } } },
    }),
  ]);
  console.log("Seed uji selesai: 3 akun, 2 percakapan, 1 regulasi, 3 versi.");
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
