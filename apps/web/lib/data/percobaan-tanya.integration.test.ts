import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { catatPercobaan } from "./percobaan-tanya";

// Uji terhadap PostgreSQL nyata; dilewati bila KYRION_UJI_DB_URL tidak diatur. Klien dibuat hanya
// dari variabel itu (tanpa .env). Perannya harus boleh DELETE (untuk membersihkan), jadi bukan
// kyrion_app yang dibatasi: pakai superuser database dev.
const URL_UJI = process.env.KYRION_UJI_DB_URL;

const h = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => h.db }));

describe.skipIf(!URL_UJI)("catatPercobaan (PostgreSQL nyata)", () => {
  let db: PrismaClient;
  const penggunaUji: string[] = [];

  async function buatPengguna(): Promise<string> {
    const { id } = await db.user.create({
      data: { email: `uji-batas-${randomUUID()}@contoh.invalid` },
      select: { id: true },
    });
    penggunaUji.push(id);
    return id;
  }
  const jumlahBaris = (userId: string) => db.percobaanTanya.count({ where: { userId } });

  beforeAll(() => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: URL_UJI }) });
    h.db = db;
  });

  afterAll(async () => {
    // Hanya baris milik pengguna yang dibuat di berkas ini.
    await db.percobaanTanya.deleteMany({ where: { userId: { in: penggunaUji } } });
    await db.user.deleteMany({ where: { id: { in: penggunaUji } } });
    await db.$disconnect();
  });

  it("5 paralel: tepat 3 lolos, yang ditolak tidak tercatat, pengguna lain tidak terpengaruh", async () => {
    const userId = await buatPengguna();
    const hasil = await Promise.all(Array.from({ length: 5 }, () => catatPercobaan(userId)));

    expect(hasil.filter((r) => r.diizinkan)).toHaveLength(3);
    const ditolak = hasil.flatMap((r) => (r.diizinkan ? [] : [r.sisaDetik]));
    expect(ditolak).toHaveLength(2);
    for (const sisaDetik of ditolak) {
      expect(sisaDetik).toBeGreaterThan(0);
      expect(sisaDetik).toBeLessThanOrEqual(60);
    }
    expect(await jumlahBaris(userId)).toBe(3);

    expect(await catatPercobaan(await buatPengguna())).toMatchObject({ diizinkan: true });
  });

  it("batas harian: ke-20 lolos, ke-21 ditolak", async () => {
    const userId = await buatPengguna();
    // 19 percobaan berumur 2 sampai 20 menit menurut jam DB: di dalam 24 jam, di luar 60 detik.
    await db.$executeRaw`
      INSERT INTO percobaan_tanya (user_id, created_at)
      SELECT ${userId}::uuid, clock_timestamp() - make_interval(mins => g) FROM generate_series(2, 20) AS g`;

    expect(await catatPercobaan(userId)).toMatchObject({ diizinkan: true });
    const ke21 = await catatPercobaan(userId);
    expect(ke21.diizinkan).toBe(false);
    // Jauh di atas 60: yang menahan batas harian, bukan batas per menit.
    if (!ke21.diizinkan) expect(ke21.sisaDetik).toBeGreaterThan(60);
    expect(await jumlahBaris(userId)).toBe(20);
  });
});
