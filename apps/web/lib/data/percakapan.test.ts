import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPrisma } from "@/lib/prisma";
import {
  cariPercakapanMilik,
  daftarPercakapanMilik,
  daftarPesan,
  hapusPercakapanMilik,
  hapusPercakapanSisiAdmin,
  riwayatTerakhir,
  simpanGiliran,
  type GiliranBaru,
} from "./percakapan";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ getPrisma: vi.fn() }));

const tx = {
  conversation: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  message: { findMany: vi.fn(), create: vi.fn() },
  auditLog: { create: vi.fn() },
  $executeRaw: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getPrisma).mockReturnValue({
    ...tx,
    $transaction: (isi: (t: typeof tx) => unknown) => isi(tx),
  } as unknown as ReturnType<typeof getPrisma>);
  tx.conversation.updateMany.mockResolvedValue({ count: 1 });
  tx.$executeRaw.mockResolvedValue(1);
});

/** SQL dan parameter dari panggilan $executeRaw bertanda pertama. */
function perintahSql() {
  const [bagian, ...nilai] = tx.$executeRaw.mock.calls[0];
  return { sql: (bagian as string[]).join("?").replace(/\s+/g, " ").trim(), nilai };
}

const milikA = { id: "percakapan-1", ownerId: "user-a", deletedByOwnerAt: null };
const giliran: GiliranBaru = {
  userId: "user-a",
  percakapanId: "percakapan-1",
  percakapanBaru: false,
  pertanyaan: "Berapa SKS maksimal?",
  jawaban: { responseType: "JAWABAN", content: "22 SKS", citations: [], responseMs: 1200 },
};

describe("cariPercakapanMilik", () => {
  it("where memuat ownerId dan deletedByOwnerAt null, tanpa melihat hapus Admin", async () => {
    tx.conversation.findFirst.mockResolvedValue(null);
    expect(await cariPercakapanMilik("user-a", "percakapan-1")).toBeNull();
    expect(tx.conversation.findFirst.mock.calls[0][0].where).toEqual(milikA);
  });
});

describe("daftarPercakapanMilik", () => {
  it("where hanya pemilik dan hapus oleh pemilik (hapus Admin diabaikan), terbaru dulu", async () => {
    tx.conversation.findMany.mockResolvedValue([]);
    await daftarPercakapanMilik("user-a");
    expect(tx.conversation.findMany).toHaveBeenCalledWith({
      where: { ownerId: "user-a", deletedByOwnerAt: null },
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, updatedAt: true },
    });
  });
});

describe("riwayatTerakhir", () => {
  it("mengambil 6 terbaru (createdAt lalu id) dan mengembalikan lama ke baru", async () => {
    tx.message.findMany.mockResolvedValue([{ content: "baru" }, { content: "lama" }]);
    expect(await riwayatTerakhir("user-a", "percakapan-1")).toEqual([{ content: "lama" }, { content: "baru" }]);
    const arg = tx.message.findMany.mock.calls[0][0];
    // Pemilik dan hapus lunak ada di where pesan (lewat relasi), bukan diperiksa terpisah.
    expect(arg.where).toEqual({ conversationId: "percakapan-1", conversation: milikA });
    expect(arg.orderBy).toEqual([{ createdAt: "desc" }, { id: "desc" }]);
    expect(arg.take).toBe(6);
    expect(arg.select).toEqual({ role: true, content: true, responseType: true });
  });
});

describe("simpanGiliran", () => {
  it("percakapan lama: cek pemilik di where, naikkan updatedAt, sisip pengguna lalu asisten", async () => {
    expect(await simpanGiliran(giliran)).toBe(true);
    expect(tx.conversation.updateMany).toHaveBeenCalledWith({ where: milikA, data: { updatedAt: expect.any(Date) } });
    expect(tx.message.create.mock.calls.map(([a]) => a.data.role)).toEqual(["PENGGUNA", "ASISTEN"]);
    expect(tx.conversation.create).not.toHaveBeenCalled();
  });

  it("terhapus saat model berjalan (atau bukan milik): tidak ada yang ditulisi", async () => {
    tx.conversation.updateMany.mockResolvedValue({ count: 0 });
    expect(await simpanGiliran(giliran)).toBe(false);
    expect(tx.message.create).not.toHaveBeenCalled();
    expect(tx.conversation.create).not.toHaveBeenCalled();
  });

  it("percakapan baru: dibuat untuk userId dengan judul dipotong 120 code point", async () => {
    const pertanyaan = "😀".repeat(130);
    expect(await simpanGiliran({ ...giliran, percakapanBaru: true, pertanyaan })).toBe(true);
    expect(tx.conversation.create).toHaveBeenCalledWith({
      data: { id: "percakapan-1", ownerId: "user-a", title: "😀".repeat(120) },
    });
    expect(tx.conversation.updateMany).not.toHaveBeenCalled();
    expect(tx.message.create).toHaveBeenCalledTimes(2);
  });
});

describe("daftarPesan", () => {
  it("filter pemilik dan hapus lunak lewat relasi, urut createdAt lalu id", async () => {
    tx.message.findMany.mockResolvedValue([]);
    expect(await daftarPesan("user-a", "percakapan-1")).toEqual([]);
    const arg = tx.message.findMany.mock.calls[0][0];
    expect(arg.where).toEqual({ conversationId: "percakapan-1", conversation: milikA });
    expect(arg.orderBy).toEqual([{ createdAt: "asc" }, { id: "asc" }]);
  });
});

// SQL persis: updated_at tidak disebut, jadi hapus tidak mengubah urutan daftar (F-43).
describe("hapusPercakapanMilik", () => {
  it("hanya menandai sisi pemilik, dengan pemilik di WHERE", async () => {
    expect(await hapusPercakapanMilik("user-a", "percakapan-1")).toBe(true);
    expect(perintahSql()).toEqual({
      sql: "UPDATE conversations SET deleted_at = now() WHERE id = ?::uuid AND owner_id = ?::uuid AND deleted_at IS NULL",
      nilai: ["percakapan-1", "user-a"],
    });
  });

  it("bukan pemilik, tidak ada, atau sudah dihapus: false", async () => {
    tx.$executeRaw.mockResolvedValue(0);
    expect(await hapusPercakapanMilik("user-b", "percakapan-1")).toBe(false);
  });
});

describe("hapusPercakapanSisiAdmin", () => {
  it("hanya menandai sisi Admin dan mencatat audit", async () => {
    expect(await hapusPercakapanSisiAdmin("admin-1", "percakapan-1")).toBe(true);
    expect(perintahSql()).toEqual({
      sql: "UPDATE conversations SET deleted_by_admin_at = now() WHERE id = ?::uuid AND deleted_by_admin_at IS NULL",
      nilai: ["percakapan-1"],
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: "admin-1",
        action: "PENGHAPUSAN",
        objectType: "conversation",
        objectId: "percakapan-1",
        keterangan: null,
      },
    });
  });

  it("tidak ada atau sudah dihapus Admin: false tanpa audit", async () => {
    tx.$executeRaw.mockResolvedValue(0);
    expect(await hapusPercakapanSisiAdmin("admin-1", "percakapan-1")).toBe(false);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });
});
