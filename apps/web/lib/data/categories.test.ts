import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { CategoryHasRegulationsError, CategoryNotFoundError } from "@/lib/domain/kategori";
import { getPrisma } from "@/lib/prisma";
import { deleteEmptyCategory, getCategoryPage } from "./categories";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("@/lib/prisma", () => ({ getPrisma: vi.fn() }));
// Client Prisma hasil generate tidak dimuat; hanya dipakai untuk instanceof di jalur galat tulis.
vi.mock("@/generated/prisma/client", () => ({ Prisma: { PrismaClientKnownRequestError: class {} } }));

const findMany = vi.fn();
const count = vi.fn();
const $transaction = vi.fn((operasi: Promise<unknown>[]) => Promise.all(operasi));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getPrisma).mockReturnValue({ category: { findMany, count }, $transaction } as unknown as ReturnType<
    typeof getPrisma
  >);
});

describe("getCategoryPage", () => {
  it("memilih id/name/slug, urut name lalu id, tanpa filter, dengan skip dan take", async () => {
    const baris = [{ id: "a", name: "Energi", slug: "energi" }];
    const queryDaftar = Promise.resolve(baris);
    const queryTotal = Promise.resolve(21);
    findMany.mockReturnValue(queryDaftar);
    count.mockReturnValue(queryTotal);

    expect(await getCategoryPage(3, 10)).toEqual({ data: baris, total: 21 });
    expect(findMany).toHaveBeenCalledWith({
      select: { id: true, name: true, slug: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: 20,
      take: 10,
    });
    expect(count).toHaveBeenCalledWith();
    // Kedua query yang sama diserahkan bersama ke satu transaksi.
    expect($transaction).toHaveBeenCalledExactlyOnceWith([queryDaftar, queryTotal]);
  });
});

describe("deleteEmptyCategory (perilaku galat tetap setelah ditambah audit)", () => {
  const audit = { actorId: "u1", keterangan: "Akademik" };
  const galatPrisma = (code: string) =>
    Object.assign(new (Prisma.PrismaClientKnownRequestError as unknown as new () => Error)(), { code });
  // Isi transaksi (isiTransaksiHapusKategoriKosong) diuji di penghapusan.test.ts; di sini hanya hasil/galatnya.
  const pakaiTransaksi = (hasil: () => unknown, findUnique = vi.fn()) =>
    vi.mocked(getPrisma).mockReturnValue({
      category: { findUnique },
      $transaction: vi.fn(async () => hasil()),
    } as unknown as ReturnType<typeof getPrisma>);

  it("P2003 dari transaksi tetap menjadi CategoryHasRegulationsError", async () => {
    pakaiTransaksi(() => Promise.reject(galatPrisma("P2003")));
    await expect(deleteEmptyCategory("k1", audit)).rejects.toBeInstanceOf(CategoryHasRegulationsError);
  });

  it("transaksi mengembalikan true: selesai tanpa galat", async () => {
    pakaiTransaksi(() => Promise.resolve(true));
    await expect(deleteEmptyCategory("k1", audit)).resolves.toBeUndefined();
  });

  it("tidak terhapus dan kategori masih ada: CategoryHasRegulationsError", async () => {
    pakaiTransaksi(
      () => Promise.resolve(false),
      vi.fn().mockResolvedValue({ id: "k1", slug: "a", name: "A", _count: { regulations: 2 } }),
    );
    await expect(deleteEmptyCategory("k1", audit)).rejects.toBeInstanceOf(CategoryHasRegulationsError);
  });

  it("tidak terhapus dan kategori tidak ada: CategoryNotFoundError", async () => {
    pakaiTransaksi(() => Promise.resolve(false), vi.fn().mockResolvedValue(null));
    await expect(deleteEmptyCategory("k1", audit)).rejects.toBeInstanceOf(CategoryNotFoundError);
  });
});
