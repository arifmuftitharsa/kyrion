// Modul 14: 30 regulasi sintetis untuk pengukuran performa, HANYA di database lokal. Dari apps/web:
// npx tsx prisma/data-perf.ts          (menambah, aman diulang)
// npx tsx prisma/data-perf.ts --hapus  (menghapus lagi)
import { loadEnvConfig } from "@next/env";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

loadEnvConfig(process.cwd());

const JUMLAH = 30;
const AWALAN = "uji-kinerja-";
const KATEGORI = "uji-kinerja";

function urlLokal(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL belum diatur.");
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
    throw new Error("Skrip ini hanya untuk database lokal (127.0.0.1 atau localhost).");
  }
  return url;
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: urlLokal() }) });

async function tambah() {
  const { id: categoryId } = await prisma.category.upsert({
    where: { slug: KATEGORI },
    create: { name: "Uji Kinerja", slug: KATEGORI },
    update: {},
  });
  for (let i = 1; i <= JUMLAH; i++) {
    const nomor = String(i).padStart(2, "0");
    await prisma.regulation.upsert({
      where: { slug: AWALAN + nomor },
      update: {},
      create: {
        slug: AWALAN + nomor,
        name: `Regulasi Uji Kinerja ${nomor}`,
        description: "Data sintetis untuk pengukuran performa.",
        categoryId,
        versions: {
          create: { versionNumber: "1", effectiveDate: new Date("2026-01-15"), status: "SAH" },
        },
      },
    });
  }
}

async function hapus() {
  const milikUji = { slug: { startsWith: AWALAN } };
  await prisma.$transaction([
    prisma.version.deleteMany({ where: { regulation: milikUji } }),
    prisma.regulation.deleteMany({ where: milikUji }),
    prisma.category.deleteMany({ where: { slug: KATEGORI } }),
  ]);
}

async function main() {
  await (process.argv.includes("--hapus") ? hapus() : tambah());
  console.log(`Regulasi uji kinerja: ${await prisma.regulation.count({ where: { slug: { startsWith: AWALAN } } })}`);
  console.log(`Regulasi seluruhnya : ${await prisma.regulation.count()}`);
}

main()
  .catch((galat) => {
    console.error(galat instanceof Error ? galat.message : galat);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
