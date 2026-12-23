import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPrisma } from "@/lib/prisma";
import { catatPercobaan } from "./percobaan-tanya";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ getPrisma: vi.fn() }));

// Jam DB tiruan, sengaja jauh dari jam aplikasi agar pemakaian jam aplikasi ketahuan.
const SEKARANG = new Date("2030-01-02T12:00:00.000Z");
const lalu = (detik: number) => ({ createdAt: new Date(SEKARANG.getTime() - detik * 1000) });
/** n percobaan berjarak `jarak` detik mulai `awal` detik lalu, terbaru dulu. */
const deret = (n: number, awal: number, jarak: number) => Array.from({ length: n }, (_, i) => lalu(awal + i * jarak));

const tx = {
  $executeRaw: vi.fn(),
  $queryRaw: vi.fn(),
  percobaanTanya: { findMany: vi.fn(), create: vi.fn() },
};
const $transaction = vi.fn((isi: (t: typeof tx) => unknown) => isi(tx));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getPrisma).mockReturnValue({ $transaction } as unknown as ReturnType<typeof getPrisma>);
  tx.$queryRaw.mockResolvedValue([{ sekarang: SEKARANG }]);
  tx.percobaanTanya.findMany.mockResolvedValue([]);
  tx.percobaanTanya.create.mockResolvedValue({ id: "percobaan-1" });
});

/** findMany tiruan: kueri ber-userId mendapat baris pribadi, selain itu baris gabungan Sivitas. */
const jalankan = (
  baris: { createdAt: Date }[],
  peran: "SIVITAS" | "ADMIN" = "SIVITAS",
  bersama: { createdAt: Date }[] = [],
) => {
  tx.percobaanTanya.findMany.mockImplementation(async ({ where }) => (where.userId ? baris : bersama));
  return catatPercobaan("user-a", peran);
};

describe("batas 3 per 60 detik", () => {
  it("percobaan ke-3 lolos", async () => {
    expect(await jalankan(deret(2, 10, 10))).toEqual({ diizinkan: true, percobaanId: "percobaan-1" });
  });

  it("ke-4 ditolak, tidak disisipkan, sisaDetik menunggu yang tertua keluar jendela", async () => {
    expect(await jalankan(deret(3, 10, 10))).toEqual({ diizinkan: false, sisaDetik: 30, batas: "pribadi" });
    expect(tx.percobaanTanya.create).not.toHaveBeenCalled();
  });

  it("percobaan yang berumur tepat 60 detik sudah di luar jendela", async () => {
    expect(await jalankan([lalu(1), lalu(2), lalu(60)])).toMatchObject({ diizinkan: true });
  });
});

describe.each([
  ["SIVITAS", 10],
  ["ADMIN", 20],
] as const)("batas harian pribadi %s: %i per 24 jam", (peran, maks) => {
  it("percobaan terakhir dalam batas lolos", async () => {
    expect(await jalankan(deret(maks - 1, 3600, 600), peran)).toMatchObject({ diizinkan: true });
  });

  it("satu di atas batas ditolak dan tidak disisipkan", async () => {
    const tertua = 3600 + (maks - 1) * 600;
    expect(await jalankan(deret(maks, 3600, 600), peran)).toEqual({
      diizinkan: false,
      sisaDetik: 86_400 - tertua,
      batas: "pribadi",
    });
    expect(tx.percobaanTanya.create).not.toHaveBeenCalled();
  });

  it("bila kedua batas pribadi terlampaui, dipakai tunggu yang terlama", async () => {
    const baris = [...deret(3, 1, 1), ...deret(maks - 3, 3600, 600)];
    expect(await jalankan(baris, peran)).toMatchObject({ sisaDetik: 86_400 - (3600 + (maks - 4) * 600) });
  });
});

describe("batas bersama 100 per 24 jam untuk semua Sivitas", () => {
  it("percobaan bersama ke-100 lolos", async () => {
    expect(await jalankan([], "SIVITAS", deret(99, 3600, 60))).toMatchObject({ diizinkan: true });
  });

  it("ke-101 ditolak dan tidak disisipkan", async () => {
    // Tertua: 3600 + 99 * 60 = 9540 detik lalu.
    expect(await jalankan([], "SIVITAS", deret(100, 3600, 60))).toEqual({
      diizinkan: false,
      sisaDetik: 86_400 - 9540,
      batas: "bersama",
    });
    expect(tx.percobaanTanya.create).not.toHaveBeenCalled();
  });

  it("dihitung hanya dari percobaan pengguna berperan SIVITAS dalam 24 jam", async () => {
    await jalankan([]);
    expect(tx.percobaanTanya.findMany.mock.calls[1]?.[0]).toMatchObject({
      where: { user: { role: "SIVITAS" }, createdAt: { gt: lalu(86_400).createdAt } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  });

  it("Admin tetap lolos saat kuota bersama habis, tanpa menghitungnya", async () => {
    expect(await jalankan([], "ADMIN", deret(100, 3600, 60))).toMatchObject({ diizinkan: true });
    expect(tx.percobaanTanya.findMany).toHaveBeenCalledTimes(1);
  });

  // Kolom: umur tertua pribadi, umur tertua bersama, batas penentu, umur penentu.
  it.each([
    [50_000, 9540, "bersama", 9540],
    [1000, 9540, "pribadi", 1000],
    [9540, 9540, "pribadi", 9540],
  ])("keduanya kena (%i, %i dtk): pakai %s", async (pribadi, bersama, batas, penentu) => {
    const hasil = await jalankan([...deret(9, 100, 10), lalu(pribadi)], "SIVITAS", [
      ...deret(99, 100, 10),
      lalu(bersama),
    ]);
    expect(hasil).toEqual({ diizinkan: false, sisaDetik: 86_400 - penentu, batas });
  });
});

describe("urutan dan jam", () => {
  it.each([
    ["SIVITAS", "percobaan_tanya:bersama"],
    ["ADMIN", "percobaan_tanya:user-a"],
  ] as const)("%s: satu kunci %s SEBELUM jam dan hitungan, di READ COMMITTED", async (peran, namaKunci) => {
    await jalankan([], peran);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    const [kunci] = tx.$executeRaw.mock.invocationCallOrder;
    expect(kunci).toBeLessThan(tx.$queryRaw.mock.invocationCallOrder[0]);
    expect(kunci).toBeLessThan(tx.percobaanTanya.findMany.mock.invocationCallOrder[0]);
    expect(tx.$executeRaw.mock.calls[0][0].join("?")).toContain("pg_advisory_xact_lock");
    expect(tx.$executeRaw.mock.calls[0][1]).toBe(namaKunci);
    expect($transaction.mock.calls[0]).toContainEqual({ isolationLevel: "ReadCommitted" });
  });

  // clock_timestamp(), bukan now(): now() = waktu mulai transaksi, sebelum antre kunci.
  it("satu nilai clock_timestamp() dipakai untuk jendela dan created_at", async () => {
    await jalankan([]);
    expect(tx.$queryRaw.mock.calls[0][0].join("")).toContain("clock_timestamp()");
    expect(tx.percobaanTanya.findMany.mock.calls[0][0].where).toEqual({
      userId: "user-a",
      createdAt: { gt: lalu(86_400).createdAt },
    });
    expect(tx.percobaanTanya.create.mock.calls[0][0].data).toEqual({ userId: "user-a", createdAt: SEKARANG });
  });
});
