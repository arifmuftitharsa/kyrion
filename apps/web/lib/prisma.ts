import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Satu instance per proses; disimpan di globalThis agar hot reload saat dev
// tidak membuat pool koneksi baru setiap kali modul dimuat ulang.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL belum diatur.");
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
    // Tanpa "error": galatnya sudah dilempar ke pemanggil, dan cetakan Prisma memuat pesan lengkapnya (T-22).
    // PRISMA_LOG=query menampilkan setiap SQL; dipakai menghitung query per halaman, bukan untuk produksi.
    log: process.env.PRISMA_LOG === "query" ? ["query", "warn"] : ["warn"],
  });
}

/** Dibuat saat query pertama, bukan saat import, agar build tidak butuh env/DB. */
export function getPrisma(): PrismaClient {
  globalForPrisma.prisma ??= createPrismaClient();
  return globalForPrisma.prisma;
}
