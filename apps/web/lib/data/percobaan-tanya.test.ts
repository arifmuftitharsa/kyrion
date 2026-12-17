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

const jalankan = (baris: { createdAt: Date }[]) => {
  tx.percobaanTanya.findMany.mockResolvedValue(baris);
  return catatPercobaan("user-a");
};

describe("batas 3 per 60 detik", () => {
  it("percobaan ke-3 lolos", async () => {
    expect(await jalankan(deret(2, 10, 10))).toEqual({ diizinkan: true, percobaanId: "percobaan-1" });
  });

  it("ke-4 ditolak, tidak disisipkan, sisaDetik menunggu yang tertua keluar jendela", async () => {
    expect(await jalankan(deret(3, 10, 10))).toEqual({ diizinkan: false, sisaDetik: 30 });
    expect(tx.percobaanTanya.create).not.toHaveBeenCalled();
  });

  it("percobaan yang berumur tepat 60 detik sudah di luar jendela", async () => {
    expect(await jalankan([lalu(1), lalu(2), lalu(60)])).toMatchObject({ diizinkan: true });
  });
});

describe("batas 20 per 24 jam", () => {
  it("percobaan ke-20 lolos", async () => {
    expect(await jalankan(deret(19, 3600, 600))).toMatchObject({ diizinkan: true });
  });

  it("ke-21 ditolak dan tidak disisipkan", async () => {
    // Tertua: 3600 + 19 * 600 = 15000 detik lalu.
    expect(await jalankan(deret(20, 3600, 600))).toEqual({ diizinkan: false, sisaDetik: 86_400 - 15_000 });
    expect(tx.percobaanTanya.create).not.toHaveBeenCalled();
  });

  it("bila kedua batas terlampaui, dipakai tunggu yang terlama", async () => {
    const baris = [...deret(3, 1, 1), ...deret(17, 3600, 600)];
    expect(await jalankan(baris)).toEqual({ diizinkan: false, sisaDetik: 86_400 - (3600 + 16 * 600) });
  });
});

describe("urutan dan jam", () => {
  it("kunci per pengguna diambil SEBELUM jam dan hitungan, di READ COMMITTED", async () => {
    await jalankan([]);
    const [kunci] = tx.$executeRaw.mock.invocationCallOrder;
    expect(kunci).toBeLessThan(tx.$queryRaw.mock.invocationCallOrder[0]);
    expect(kunci).toBeLessThan(tx.percobaanTanya.findMany.mock.invocationCallOrder[0]);
    expect(tx.$executeRaw.mock.calls[0][0].join("?")).toContain("pg_advisory_xact_lock");
    expect(tx.$executeRaw.mock.calls[0][1]).toBe("percobaan_tanya:user-a");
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
