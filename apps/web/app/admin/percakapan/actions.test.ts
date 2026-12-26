import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { daftarPercakapanAdmin, daftarPercakapanMilik } from "@/lib/data/percakapan";
import { findActiveUserById } from "@/lib/data/users";
import { bacaPercakapan, hapusPercakapanAdmin } from "./actions";

// Aksi, penjaga (wajibAdmin), skema, dan lib/data dipakai asli; hanya sumber sesi, next/*, dan
// Prisma yang ditiru.
const h = vi.hoisted(() => ({ prisma: undefined as unknown, getSession: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
}));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: h.getSession } }) }));
vi.mock("@/lib/data/users", () => ({ findActiveUserById: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => h.prisma }));

const ADMIN = "admin-1";
const id = (n: number) => `0198a3a0-0000-7000-8000-00000000000${n}`;
const [BIASA, DIHAPUS_PEMILIK, DIHAPUS_ADMIN, TIDAK_ADA] = [1, 2, 3, 9].map(id);

function baris(idBaris: string, hari: number, ubah: object = {}) {
  return {
    id: idBaris,
    ownerId: "user-a",
    title: `t-${hari}`,
    updatedAt: new Date(Date.UTC(2026, 11, hari)),
    deletedByOwnerAt: null as Date | null,
    deletedByAdminAt: null as Date | null,
    ...ubah,
  };
}

let tabel: ReturnType<typeof baris>[];
let urutan: string[];

const cocok = (where: Record<string, unknown>) => (b: object) =>
  Object.entries(where).every(([kolom, nilai]) => (b as Record<string, unknown>)[kolom] === nilai);
const findMany = async ({ where }: { where: Record<string, unknown> }) =>
  tabel.filter(cocok(where)).sort((x, y) => y.updatedAt.getTime() - x.updatedAt.getTime());

// Pesan, audit, dan penulisan hanya ada di klien transaksi: pemakaian di luar transaksi gagal.
const tx = {
  conversation: {
    findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => tabel.find(cocok(where)) ?? null),
  },
  auditLog: {
    create: vi.fn(async (arg: { data: object }) => {
      urutan.push("audit");
      return arg;
    }),
  },
  message: {
    findMany: vi.fn(async (arg: { where: object }) => {
      urutan.push("pesan");
      return (
        arg && [
          { id: "m1", role: "PENGGUNA", responseType: null, content: "rahasia isi", citations: [] },
          {
            id: "m2",
            role: "ASISTEN",
            responseType: "JAWABAN",
            content: "jawab",
            citations: [{ regulasi: "R", versi: "1", heading: null, kutipan: "bocor", chunk_id: "c" }],
          },
        ]
      );
    }),
  },
  $executeRaw: vi.fn(async (sql: TemplateStringsArray, idBaris: string) => {
    expect(sql.join("?")).toContain("deleted_by_admin_at = now()");
    const kena = tabel.filter((b) => b.id === idBaris && !b.deletedByAdminAt);
    for (const b of kena) b.deletedByAdminAt = new Date();
    return kena.length;
  }),
};
const prismaTiruan = {
  conversation: { findMany },
  $transaction: vi.fn(async (isi: (t: typeof tx) => unknown) => isi(tx)),
};

const sebagai = (role: "ADMIN" | "SIVITAS") =>
  vi.mocked(findActiveUserById).mockResolvedValue({ id: ADMIN, email: "a@contoh.invalid", role });
const masukan = (ubah: object = {}) => ({ id: BIASA, alasan: "menindaklanjuti laporan", ...ubah });
const tanpaData = () => {
  expect(prismaTiruan.$transaction).not.toHaveBeenCalled();
  expect(urutan).toEqual([]);
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  h.prisma = prismaTiruan;
  h.getSession.mockResolvedValue({ user: { id: ADMIN }, session: { id: "s" } });
  sebagai("ADMIN");
  urutan = [];
  tabel = [
    baris(BIASA, 1),
    baris(DIHAPUS_PEMILIK, 2, { deletedByOwnerAt: new Date() }),
    baris(DIHAPUS_ADMIN, 3, { deletedByAdminAt: new Date() }),
  ];
});

describe("penjaga", () => {
  it.each([
    ["bacaPercakapan", () => bacaPercakapan(masukan())],
    ["hapusPercakapanAdmin", () => hapusPercakapanAdmin(BIASA)],
  ])("%s: anonim dialihkan dan Sivitas 404 tanpa data tersentuh", async (_nama, panggil) => {
    h.getSession.mockResolvedValueOnce(null);
    await expect(panggil()).rejects.toThrow("REDIRECT:/masuk");
    sebagai("SIVITAS");
    await expect(panggil()).rejects.toThrow("NOT_FOUND");
    tanpaData();
  });
});

describe("bacaPercakapan", () => {
  it.each([
    ["id bukan UUID", masukan({ id: "1" })],
    ["alasan kosong", masukan({ alasan: "" })],
    ["alasan hanya spasi", masukan({ alasan: " \n\t " })],
    ["alasan 301 karakter", masukan({ alasan: "a".repeat(301) })],
    ["tanpa alasan", { id: BIASA }],
    ["kunci tambahan", masukan({ adminId: "lain" })],
    ["bukan objek", "x"],
    ["null", null],
  ])("menolak %s tanpa menyentuh data", async (_nama, m) => {
    expect(await bacaPercakapan(m)).toMatchObject({ ok: false });
    tanpaData();
  });

  it("satu transaksi: audit dengan alasan terpangkas dulu, baru pesan; sitasi dibersihkan", async () => {
    const hasil = await bacaPercakapan(masukan({ alasan: "  laporan  " }));

    expect(prismaTiruan.$transaction).toHaveBeenCalledTimes(1);
    expect(urutan).toEqual(["audit", "pesan"]);
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: ADMIN,
        action: "BUKA_PERCAKAPAN",
        objectType: "conversation",
        objectId: BIASA,
        keterangan: "laporan",
      },
    });
    expect(hasil).toMatchObject({ ok: true, daftar: [{ content: "rahasia isi" }, { content: "jawab" }] });
    expect(JSON.stringify(hasil)).not.toMatch(/bocor|chunk_id/);
  });

  it("audit gagal: isi tidak dibaca atau dikembalikan, log tanpa alasan, isi, atau email", async () => {
    tx.auditLog.create.mockRejectedValueOnce(new Error("gagal: menindaklanjuti laporan"));
    const hasil = await bacaPercakapan(masukan());

    expect(hasil.ok).toBe(false);
    expect(tx.message.findMany).not.toHaveBeenCalled();
    expect(JSON.stringify(hasil)).not.toContain("rahasia isi");
    const log = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(log).toContain("baca_percakapan_gagal");
    expect(log).not.toMatch(/laporan|rahasia|@/);
    expect(vi.mocked(console.error).mock.calls).toEqual([["bacaPercakapan gagal:", "Error"]]);
  });

  it("tidak ada dan sudah dihapus Admin dijawab sama, tanpa audit", async () => {
    const hasil = await bacaPercakapan(masukan({ id: TIDAK_ADA }));
    expect(hasil.ok).toBe(false);
    expect(await bacaPercakapan(masukan({ id: DIHAPUS_ADMIN }))).toEqual(hasil);
    expect(urutan).toEqual([]);
  });

  it("yang dihapus pemilik tetap bisa dibaca", async () => {
    expect((await bacaPercakapan(masukan({ id: DIHAPUS_PEMILIK }))).ok).toBe(true);
  });
});

describe("daftar dan hapus sisi Admin", () => {
  it("daftar: tanpa yang dihapus Admin; yang dihapus pemilik tetap ada", async () => {
    expect((await daftarPercakapanAdmin()).map((b) => b.id)).toEqual([DIHAPUS_PEMILIK, BIASA]);
  });

  it("hapus: hilang dari daftar Admin, sisi pemilik tidak berubah", async () => {
    expect(await hapusPercakapanAdmin(BIASA)).toEqual({});
    expect((await daftarPercakapanAdmin()).map((b) => b.id)).toEqual([DIHAPUS_PEMILIK]);
    expect((await daftarPercakapanMilik("user-a")).map((b) => b.id)).toEqual([DIHAPUS_ADMIN, BIASA]);
    expect(revalidatePath).toHaveBeenCalledWith("/admin/percakapan");
  });

  it("hapus: tidak ada, sudah dihapus, atau id salah dijawab sama", async () => {
    const hasil = await hapusPercakapanAdmin(TIDAK_ADA);
    expect(hasil.pesan).toContain("tidak dapat disembunyikan"); // sama dengan tombolnya, Hide from Admins
    expect(await hapusPercakapanAdmin(DIHAPUS_ADMIN)).toEqual(hasil);
    expect(await hapusPercakapanAdmin("1")).toEqual(hasil);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });
});
