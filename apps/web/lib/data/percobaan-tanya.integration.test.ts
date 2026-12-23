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

  async function buatPengguna(role: "SIVITAS" | "ADMIN" = "SIVITAS"): Promise<string> {
    const { id } = await db.user.create({
      data: { email: `uji-batas-${randomUUID()}@contoh.invalid`, role },
      select: { id: true },
    });
    penggunaUji.push(id);
    return id;
  }
  const jumlahBaris = (userId: string) => db.percobaanTanya.count({ where: { userId } });
  // Berumur 2 menit ke atas menurut jam DB: di dalam 24 jam, di luar 60 detik.
  const isiPercobaan = (userId: string, n: number) => db.$executeRaw`
    INSERT INTO percobaan_tanya (user_id, created_at)
    SELECT ${userId}::uuid, clock_timestamp() - make_interval(mins => 2 + g) FROM generate_series(1, ${n}::int) AS g`;
  const jumlahSivitas = () =>
    db.percobaanTanya.count({
      where: { user: { role: "SIVITAS" }, createdAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
    });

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
    const hasil = await Promise.all(Array.from({ length: 5 }, () => catatPercobaan(userId, "SIVITAS")));

    expect(hasil.filter((r) => r.diizinkan)).toHaveLength(3);
    const ditolak = hasil.flatMap((r) => (r.diizinkan ? [] : [r.sisaDetik]));
    expect(ditolak).toHaveLength(2);
    for (const sisaDetik of ditolak) {
      expect(sisaDetik).toBeGreaterThan(0);
      expect(sisaDetik).toBeLessThanOrEqual(60);
    }
    expect(await jumlahBaris(userId)).toBe(3);

    expect(await catatPercobaan(await buatPengguna(), "SIVITAS")).toMatchObject({ diizinkan: true });
  });

  it.each([
    ["SIVITAS", 10],
    ["ADMIN", 20],
  ] as const)("batas harian pribadi %s: ke-%i lolos, berikutnya ditolak", async (peran, maks) => {
    const userId = await buatPengguna(peran);
    await isiPercobaan(userId, maks - 1);

    expect(await catatPercobaan(userId, peran)).toMatchObject({ diizinkan: true });
    const berikutnya = await catatPercobaan(userId, peran);
    // Jauh di atas 60: yang menahan batas harian, bukan batas per menit.
    expect(berikutnya).toMatchObject({ diizinkan: false, batas: "pribadi" });
    if (!berikutnya.diizinkan) expect(berikutnya.sisaDetik).toBeGreaterThan(60);
    expect(await jumlahBaris(userId)).toBe(maks);
  });

  // Hitungan bersama mencakup seluruh database uji, jadi diisi sampai 99 dari yang sudah ada.
  it("batas bersama: dua Sivitas bersamaan di 99, tepat satu lolos; Admin tetap lolos", async () => {
    const sudahAda = await jumlahSivitas();
    expect(sudahAda, "database uji memuat terlalu banyak percobaan Sivitas").toBeLessThanOrEqual(99);
    await isiPercobaan(await buatPengguna(), 99 - sudahAda);
    // Percobaan Admin tidak ikut hitungan bersama.
    await isiPercobaan(await buatPengguna("ADMIN"), 5);
    const [a, b] = [await buatPengguna(), await buatPengguna()];

    const hasil = await Promise.all([catatPercobaan(a, "SIVITAS"), catatPercobaan(b, "SIVITAS")]);

    expect(hasil.filter((r) => r.diizinkan)).toHaveLength(1);
    expect(hasil.filter((r) => !r.diizinkan)).toEqual([expect.objectContaining({ batas: "bersama" })]);
    expect(await jumlahSivitas()).toBe(100);
    expect(await catatPercobaan(await buatPengguna("ADMIN"), "ADMIN")).toMatchObject({ diizinkan: true });
  });
});
