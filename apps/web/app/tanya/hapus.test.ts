import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { daftarPercakapanMilik } from "@/lib/data/percakapan";
import { findActiveUserById } from "@/lib/data/users";
import { hapusPercakapanSaya } from "./actions";

// Aksi, penjaga (wajibMasuk), dan lib/data dipakai asli; hanya sumber sesi, next/*, dan Prisma yang
// ditiru. SQL yang sebenarnya diuji di lib/data/percakapan*.test.ts.
const h = vi.hoisted(() => ({ prisma: undefined as unknown, getSession: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
  notFound: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: h.getSession } }) }));
vi.mock("@/lib/data/users", () => ({ findActiveUserById: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => h.prisma }));

const A = "user-a";
const id = (n: number) => `0198a3a0-0000-7000-8000-00000000000${n}`;
const [MILIK_A, MILIK_B, DIHAPUS_A, DIHAPUS_ADMIN, TIDAK_ADA] = [1, 2, 3, 4, 9].map(id);

function baris(idBaris: string, ownerId: string, hari: number, ubah: object = {}) {
  return {
    id: idBaris,
    ownerId,
    title: `t-${hari}`,
    updatedAt: new Date(Date.UTC(2026, 11, hari)),
    deletedByOwnerAt: null as Date | null,
    deletedByAdminAt: null as Date | null,
    ...ubah,
  };
}

let tabel: ReturnType<typeof baris>[];
const salinan = (idBaris: string) => ({ ...tabel.find((b) => b.id === idBaris)! });

// Prisma di memori: findMany menerapkan where apa adanya (kesamaan per kolom); $executeRaw hanya
// menyaring pemilik bila SQL-nya memang menyebut owner_id.
const prismaTiruan = {
  conversation: {
    findMany: async ({ where }: { where: Record<string, unknown> }) =>
      tabel
        .filter((b) => Object.entries(where).every(([kolom, nilai]) => b[kolom as keyof typeof b] === nilai))
        .sort((x, y) => y.updatedAt.getTime() - x.updatedAt.getTime()),
  },
  $executeRaw: vi.fn(async (sql: TemplateStringsArray, idBaris: string, userId: string) => {
    const kena = tabel.filter(
      (b) => b.id === idBaris && (!sql.join("?").includes("owner_id") || b.ownerId === userId) && !b.deletedByOwnerAt,
    );
    for (const b of kena) b.deletedByOwnerAt = new Date();
    return kena.length;
  }),
};

beforeEach(() => {
  vi.clearAllMocks();
  h.prisma = prismaTiruan;
  h.getSession.mockResolvedValue({ user: { id: A }, session: { id: "s" } });
  vi.mocked(findActiveUserById).mockResolvedValue({ id: A, email: "a@contoh.invalid", role: "SIVITAS" });
  tabel = [
    baris(MILIK_A, A, 1),
    baris(MILIK_B, "user-b", 2),
    baris(DIHAPUS_A, A, 3, { deletedByOwnerAt: new Date() }),
    baris(DIHAPUS_ADMIN, A, 4, { deletedByAdminAt: new Date() }),
  ];
});

describe("daftarPercakapanMilik", () => {
  it("tanpa milik orang lain dan yang dihapus pemilik; yang dihapus Admin tetap tampil; terbaru dulu", async () => {
    expect((await daftarPercakapanMilik(A)).map((b) => b.id)).toEqual([DIHAPUS_ADMIN, MILIK_A]);
  });
});

describe("hapusPercakapanSaya", () => {
  it("milik sendiri: hilang dari daftar dan halaman dimuat ulang", async () => {
    expect(await hapusPercakapanSaya(MILIK_A)).toEqual({});
    expect((await daftarPercakapanMilik(A)).map((b) => b.id)).toEqual([DIHAPUS_ADMIN]);
    expect(revalidatePath).toHaveBeenCalledWith("/tanya");
  });

  it("BOLA: milik orang lain ditolak dan barisnya tidak berubah", async () => {
    const sebelum = salinan(MILIK_B);
    expect((await hapusPercakapanSaya(MILIK_B)).pesan).toBeTruthy();
    expect(salinan(MILIK_B)).toEqual(sebelum);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("id tidak ada, milik orang lain, dan sudah dihapus dijawab sama persis", async () => {
    const hasil = await Promise.all([TIDAK_ADA, MILIK_B, DIHAPUS_A].map((i) => hapusPercakapanSaya(i)));
    expect(hasil[0].pesan).toBeTruthy();
    expect(hasil).toEqual([hasil[0], hasil[0], hasil[0]]);
  });

  it("id bukan UUID: jawaban yang sama, data tidak disentuh", async () => {
    const tidakAda = await hapusPercakapanSaya(TIDAK_ADA);
    prismaTiruan.$executeRaw.mockClear();
    expect(await hapusPercakapanSaya("1 OR 1=1")).toEqual(tidakAda);
    expect(prismaTiruan.$executeRaw).not.toHaveBeenCalled();
  });

  it("anonim dialihkan ke /masuk, data tidak disentuh", async () => {
    h.getSession.mockResolvedValue(null);
    await expect(hapusPercakapanSaya(MILIK_A)).rejects.toThrow("REDIRECT:/masuk");
    expect(prismaTiruan.$executeRaw).not.toHaveBeenCalled();
  });
});
