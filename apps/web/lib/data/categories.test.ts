import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPrisma } from "@/lib/prisma";
import { getCategoryPage } from "./categories";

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
  vi.mocked(getPrisma).mockReturnValue(
    { category: { findMany, count }, $transaction } as unknown as ReturnType<typeof getPrisma>,
  );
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
