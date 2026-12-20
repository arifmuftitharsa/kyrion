import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import {
  bacaPercakapanAdmin,
  daftarPercakapanAdmin,
  daftarPercakapanMilik,
  daftarPesan,
  hapusPercakapanMilik,
  hapusPercakapanSisiAdmin,
  riwayatTerakhir,
  simpanGiliran,
  type GiliranBaru,
} from "./percakapan";

// Uji terhadap PostgreSQL nyata; dilewati bila KYRION_UJI_DB_URL tidak diatur. Klien dibuat hanya
// dari variabel itu (tanpa .env). Perannya harus boleh DELETE (untuk membersihkan), jadi bukan
// kyrion_app yang dibatasi: pakai superuser database dev.
const URL_UJI = process.env.KYRION_UJI_DB_URL;

const h = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => h.db }));

describe.skipIf(!URL_UJI)("percakapan (PostgreSQL nyata)", () => {
  let db: PrismaClient;
  let pemilik: string;
  let orangLain: string;

  async function buatPengguna(): Promise<string> {
    const { id } = await db.user.create({
      data: { email: `uji-percakapan-${randomUUID()}@contoh.invalid` },
      select: { id: true },
    });
    return id;
  }

  const giliran = (percakapanId: string, n: number, ubah: Partial<GiliranBaru> = {}): GiliranBaru => ({
    userId: pemilik,
    percakapanId,
    percakapanBaru: false,
    pertanyaan: `p${n}`,
    jawaban: { responseType: "JAWABAN", content: `j${n}`, citations: [{ regulasi: "uji" }], responseMs: 10 },
    ...ubah,
  });

  async function buatPercakapan(): Promise<string> {
    const id = randomUUID();
    expect(await simpanGiliran(giliran(id, 1, { percakapanBaru: true }))).toBe(true);
    return id;
  }
  const jumlahPesan = (conversationId: string) => db.message.count({ where: { conversationId } });
  const percakapan = (id: string) => db.conversation.findUniqueOrThrow({ where: { id } });
  const isiRiwayat = async (userId: string, id: string) => (await riwayatTerakhir(userId, id)).map((m) => m.content);

  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: URL_UJI }) });
    h.db = db;
    pemilik = await buatPengguna();
    orangLain = await buatPengguna();
  });

  afterAll(async () => {
    // Hanya baris milik dua pengguna uji; urutan mengikuti FK.
    const ids = [pemilik, orangLain].filter(Boolean);
    await db.message.deleteMany({ where: { conversation: { ownerId: { in: ids } } } });
    await db.conversation.deleteMany({ where: { ownerId: { in: ids } } });
    await db.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  it("percakapan baru menyimpan 2 pesan dan judul terpotong lolos CHECK", async () => {
    const id = randomUUID();
    const pertanyaan = "😀".repeat(130);
    expect(await simpanGiliran(giliran(id, 1, { percakapanBaru: true, pertanyaan }))).toBe(true);
    expect(await jumlahPesan(id)).toBe(2);
    expect((await percakapan(id)).title).toBe("😀".repeat(120));
  });

  it("percakapan lanjutan menaikkan updatedAt", async () => {
    const id = await buatPercakapan();
    const lama = new Date("2000-01-01T00:00:00Z");
    await db.conversation.update({ where: { id }, data: { updatedAt: lama } });

    expect(await simpanGiliran(giliran(id, 2))).toBe(true);
    expect((await percakapan(id)).updatedAt.getTime()).toBeGreaterThan(lama.getTime());
    expect(await jumlahPesan(id)).toBe(4);
  });

  it("bukan pemilik: tidak menulis, riwayat kosong", async () => {
    const id = await buatPercakapan();
    expect(await simpanGiliran(giliran(id, 2, { userId: orangLain }))).toBe(false);
    expect(await jumlahPesan(id)).toBe(2);
    expect(await isiRiwayat(orangLain, id)).toEqual([]);
  });

  it("dihapus lunak: tidak menulis, riwayat kosong bahkan untuk pemilik", async () => {
    const id = await buatPercakapan();
    await db.conversation.update({ where: { id }, data: { deletedByOwnerAt: new Date() } });
    expect(await simpanGiliran(giliran(id, 2))).toBe(false);
    expect(await jumlahPesan(id)).toBe(2);
    expect(await isiRiwayat(pemilik, id)).toEqual([]);
  });

  it("daftarPesan: semua pesan urut untuk pemilik; kosong bagi orang lain dan setelah dihapus", async () => {
    const id = await buatPercakapan();
    await simpanGiliran(giliran(id, 2));
    expect((await daftarPesan(pemilik, id)).map((m) => m.content)).toEqual(["p1", "j1", "p2", "j2"]);
    expect(await daftarPesan(orangLain, id)).toEqual([]);
    await db.conversation.update({ where: { id }, data: { deletedByOwnerAt: new Date() } });
    expect(await daftarPesan(pemilik, id)).toEqual([]);
  });

  it("hapus pemilik: hanya sisi pemilik, updatedAt tetap, orang lain ditolak", async () => {
    const id = await buatPercakapan();
    const sebelum = await percakapan(id);
    expect(await hapusPercakapanMilik(orangLain, id)).toBe(false);
    expect((await percakapan(id)).deletedByOwnerAt).toBeNull();

    expect(await hapusPercakapanMilik(pemilik, id)).toBe(true);
    const sesudah = await percakapan(id);
    expect(sesudah.deletedByOwnerAt).not.toBeNull();
    expect(sesudah.deletedByAdminAt).toBeNull();
    expect(sesudah.updatedAt).toEqual(sebelum.updatedAt);
    expect(await hapusPercakapanMilik(pemilik, id)).toBe(false);
  });

  it("hapus Admin: pemilik tetap membaca dan melanjutkan, tanda Admin bertahan, audit tercatat", async () => {
    const id = await buatPercakapan();
    const sebelum = await percakapan(id);
    expect(await hapusPercakapanSisiAdmin(orangLain, id)).toBe(true);

    const sesudah = await percakapan(id);
    expect(sesudah.deletedByOwnerAt).toBeNull();
    expect(sesudah.updatedAt).toEqual(sebelum.updatedAt);
    expect(await simpanGiliran(giliran(id, 2))).toBe(true);
    expect((await percakapan(id)).deletedByAdminAt).toEqual(sesudah.deletedByAdminAt);
    expect(await isiRiwayat(pemilik, id)).toEqual(["p1", "j1", "p2", "j2"]);

    expect(await hapusPercakapanSisiAdmin(orangLain, id)).toBe(false);
    expect(await db.auditLog.count({ where: { objectId: id, action: "PENGHAPUSAN" } })).toBe(1);
  });

  it("daftar pemilik: tanpa yang dihapus pemilik, hapus Admin tetap tampil, orang lain tidak melihat", async () => {
    const dihapusAdmin = await buatPercakapan();
    const dihapusPemilik = await buatPercakapan();
    await hapusPercakapanSisiAdmin(orangLain, dihapusAdmin);
    await hapusPercakapanMilik(pemilik, dihapusPemilik);

    const idPemilik = (await daftarPercakapanMilik(pemilik)).map((p) => p.id);
    expect(idPemilik).toContain(dihapusAdmin);
    expect(idPemilik).not.toContain(dihapusPemilik);
    expect((await daftarPercakapanMilik(orangLain)).map((p) => p.id)).not.toContain(dihapusAdmin);
  });

  it("Admin membaca: audit dengan alasan tercatat; daftar Admin memuat yang dihapus pemilik saja", async () => {
    const dibaca = await buatPercakapan();
    await hapusPercakapanMilik(pemilik, dibaca);
    expect((await bacaPercakapanAdmin(orangLain, dibaca, "alasan uji"))?.map((m) => m.content)).toEqual(["p1", "j1"]);
    const audit = await db.auditLog.findMany({ where: { objectId: dibaca, action: "BUKA_PERCAKAPAN" } });
    expect(audit).toMatchObject([{ actorId: orangLain, objectType: "conversation", keterangan: "alasan uji" }]);
    expect((await daftarPercakapanAdmin()).map((p) => p.id)).toContain(dibaca);

    await hapusPercakapanSisiAdmin(orangLain, dibaca);
    expect((await daftarPercakapanAdmin()).map((p) => p.id)).not.toContain(dibaca);
    expect(await bacaPercakapanAdmin(orangLain, dibaca, "lagi")).toBeNull();
  });

  it("audit gagal (pelaku tidak ada): isi tidak dikembalikan", async () => {
    const id = await buatPercakapan();
    await expect(bacaPercakapanAdmin(randomUUID(), id, "alasan")).rejects.toThrow();
  });

  it("riwayat: 6 pesan terakhir, lama ke baru", async () => {
    const id = await buatPercakapan();
    for (const n of [2, 3, 4]) await simpanGiliran(giliran(id, n));
    expect(await isiRiwayat(pemilik, id)).toEqual(["p2", "j2", "p3", "j3", "p4", "j4"]);
  });
});
