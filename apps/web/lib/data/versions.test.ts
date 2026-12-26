import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isiTransaksiSahkan } from "@/lib/data/pengesahan";
import { siapkanPenandatanganDariEnv } from "@/lib/data/penandatangan-env";
import {
  PenandatanganBelumSiapError,
  VersionNotEditableError,
  VersionNumberTakenError,
} from "@/lib/domain/versi-admin";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";
import { createVersion, getAdminVersions, sahkanVersiDenganAudit, updateDraftVersion } from "./versions";

// Hanya modul yang dibutuhkan jalur sahkan yang dipakai; sisanya ditiru agar impor tidak berefek.
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/generated/prisma/client", () => ({ Prisma: { PrismaClientKnownRequestError: class {} } }));
vi.mock("@/lib/integritas-versi", () => ({ tandatanganiVersi: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ getPrisma: vi.fn() }));
vi.mock("@/lib/data/penandatangan-env", () => ({ siapkanPenandatanganDariEnv: vi.fn() }));
vi.mock("@/lib/data/pengesahan", () => ({ isiTransaksiSahkan: vi.fn(), isiTransaksiBatalkan: vi.fn() }));
vi.mock("@/lib/data/versi-tulis", () => ({
  catatUnggahBerkas: vi.fn(),
  isiTransaksiBuat: vi.fn(),
  isiTransaksiHapus: vi.fn(),
}));

const tx = { penanda: "tx" };
const penandatangan = { kunciPrivat: "kunci", idKunci: "a".repeat(32) };

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-14T03:00:00Z"));
  vi.mocked(siapkanPenandatanganDariEnv).mockResolvedValue(penandatangan as never);
  vi.mocked(getPrisma).mockReturnValue({
    $transaction: vi.fn((fn: (t: unknown) => Promise<void>) => fn(tx)),
  } as unknown as ReturnType<typeof getPrisma>);
});
afterEach(() => vi.useRealTimers());

describe("sahkanVersiDenganAudit", () => {
  it("membentuk keterangan dan waktu, lalu memanggil isiTransaksiSahkan di transaksi", async () => {
    const penanda = new Date("2026-11-01T00:00:00Z");
    await sahkanVersiDenganAudit({
      regulasi: { id: "r1", name: "Aturan Contoh" },
      versi: { id: "v1", versionNumber: "2.0" },
      penanda,
      admin: { id: "u1" },
    });
    expect(isiTransaksiSahkan).toHaveBeenCalledWith(tx, {
      regulationId: "r1",
      versionId: "v1",
      penanda,
      actorId: "u1",
      keterangan: "Aturan Contoh, versi 2.0",
      waktu: new Date("2026-11-14T03:00:00Z"),
      penandatangan,
    });
  });

  it("penandatangan tidak siap: ditolak sebelum transaksi dibuka", async () => {
    const galat = new PenandatanganBelumSiapError("belum siap");
    vi.mocked(siapkanPenandatanganDariEnv).mockRejectedValue(galat);
    await expect(
      sahkanVersiDenganAudit({
        regulasi: { id: "r1", name: "A" },
        versi: { id: "v1", versionNumber: "1" },
        penanda: new Date(),
        admin: { id: "u1" },
      }),
    ).rejects.toBe(galat);
    expect(getPrisma).not.toHaveBeenCalled();
    expect(isiTransaksiSahkan).not.toHaveBeenCalled();
  });

  it("galat dari transaksi diteruskan apa adanya", async () => {
    const galat = new Error("gagal");
    vi.mocked(isiTransaksiSahkan).mockRejectedValue(galat);
    await expect(
      sahkanVersiDenganAudit({
        regulasi: { id: "r1", name: "A" },
        versi: { id: "v1", versionNumber: "1" },
        penanda: new Date(),
        admin: { id: "u1" },
      }),
    ).rejects.toBe(galat);
  });
});

describe("getAdminVersions", () => {
  it("status indeks ikut dibaca dan diteruskan (F-44 butir 1)", async () => {
    const indexJob = { status: "GAGAL", failureReason: "tag-integritas-tidak-cocok" };
    const findMany = vi
      .fn()
      .mockResolvedValue([
        { id: "v1", status: "SAH", effectiveDate: new Date("2026-01-01"), indexJob, _count: { changes: 0 } },
      ]);
    vi.mocked(getPrisma).mockReturnValue({ version: { findMany } } as unknown as ReturnType<typeof getPrisma>);

    const [versi] = await getAdminVersions("r1");

    expect(findMany.mock.calls[0][0].select.indexJob).toEqual({ select: { status: true, failureReason: true } });
    expect(versi.indexJob).toEqual(indexJob);
  });
});

const MASUKAN = { versionNumber: "1", effectiveDate: "2026-01-01", changeSummary: null };
const PELAKU = { actorId: "u1", keterangan: "" };

describe("createVersion", () => {
  it("nomor versi yang sudah dipakai regulasi itu ditolak (F-12 butir 3)", async () => {
    const GalatPrisma = Prisma.PrismaClientKnownRequestError as unknown as new () => Error;
    const bentrok = Object.assign(new GalatPrisma(), { code: "P2002" });
    vi.mocked(getPrisma).mockReturnValue({
      $transaction: vi.fn().mockRejectedValue(bentrok),
    } as unknown as ReturnType<typeof getPrisma>);

    await expect(createVersion("r1", MASUKAN, PELAKU)).rejects.toBeInstanceOf(VersionNumberTakenError);
  });
});

describe("updateDraftVersion (F-13)", () => {
  // Disahkan sebelum dibaca (findFirst kosong) atau tepat di antara baca dan tulis (updateMany 0 baris).
  it.each([
    ["sudah disahkan", null],
    ["disahkan saat sedang diubah", { fileKey: null, fileName: null, fileSize: null, fileSha256: null }],
  ])("versi yang %s tidak bisa diubah", async (_keadaan, saat) => {
    const version = { findFirst: vi.fn().mockResolvedValue(saat), updateMany: vi.fn().mockResolvedValue({ count: 0 }) };
    vi.mocked(getPrisma).mockReturnValue({
      $transaction: vi.fn((fn: (t: unknown) => Promise<number>) => fn({ version })),
    } as unknown as ReturnType<typeof getPrisma>);

    await expect(updateDraftVersion("r1", "v1", MASUKAN, PELAKU)).rejects.toBeInstanceOf(VersionNotEditableError);
    expect(version.findFirst.mock.calls[0][0].where).toEqual({ id: "v1", regulationId: "r1", status: "DRAF" });
    for (const [panggilan] of version.updateMany.mock.calls) expect(panggilan.where.status).toBe("DRAF");
  });
});
