// Prisma untuk database uji (seed dan auth setup). Dimuat lewat tsx; Playwright tidak bisa memuatnya.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const akar = path.join(__dirname, "..");

// Penjaga memeriksa .env.test, dan koneksi diambil dari berkas yang sama (bukan process.env),
// sehingga variabel shell tidak bisa membelokkan tulisan ke database lain.
export function prismaUji(): PrismaClient {
  execFileSync(process.execPath, ["scripts/cek-db-uji.mjs"], { cwd: akar, stdio: "inherit" });
  const { DATABASE_URL } = parseEnv(readFileSync(path.join(akar, ".env.test"), "utf8"));
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: DATABASE_URL }) });
}
