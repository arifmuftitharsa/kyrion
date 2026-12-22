// Seed database uji (dipanggil db:uji). DATA SINTETIS dari tests/fixture.ts.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { akunUji, regulasiUji } from "../tests/fixture";

const akar = path.join(__dirname, "..");

// Penjaga memeriksa .env.test, dan koneksi diambil dari berkas yang sama (bukan process.env),
// sehingga variabel shell tidak bisa membelokkan seed ke database lain.
execFileSync(process.execPath, ["scripts/cek-db-uji.mjs"], { cwd: akar, stdio: "inherit" });
const { DATABASE_URL } = parseEnv(readFileSync(path.join(akar, ".env.test"), "utf8"));
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: DATABASE_URL }) });

async function main() {
  const { category, versi, ...regulasi } = regulasiUji();
  const versions = Object.values(versi).map((v) => ({ ...v, effectiveDate: new Date(v.effectiveDate) }));
  await prisma.$transaction([
    prisma.user.createMany({ data: Object.values(akunUji()) }),
    prisma.category.create({
      data: { ...category, regulations: { create: { ...regulasi, versions: { create: versions } } } },
    }),
  ]);
  console.log("Seed uji selesai: 3 akun, 1 regulasi, 3 versi.");
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
