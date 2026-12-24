import { describe, expect, it, vi } from "vitest";
import { VersionNotEditableError } from "@/lib/domain/versi-admin";
import { getPrisma } from "@/lib/prisma";
import { createChange, deleteChange, updateChange } from "./changes";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ getPrisma: vi.fn() }));

const MASUKAN = { description: "Batas SKS naik", source: "CHANGELOG", page: 12 } as const;

describe("butir perubahan pada versi yang sudah disahkan (F-13)", () => {
  it.each([
    ["ditambah", () => createChange("r1", "v1", MASUKAN)],
    ["diubah", () => updateChange("r1", "v1", "c1", MASUKAN)],
    ["dihapus", () => deleteChange("r1", "v1", "c1")],
  ])("tidak bisa %s", async (_aksi, tulis) => {
    const version = { updateMany: vi.fn().mockResolvedValue({ count: 0 }) };
    const change = { create: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() };
    vi.mocked(getPrisma).mockReturnValue({
      $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn({ version, change }),
    } as unknown as ReturnType<typeof getPrisma>);

    await expect(tulis()).rejects.toBeInstanceOf(VersionNotEditableError);
    expect(version.updateMany.mock.calls[0][0].where).toEqual({ id: "v1", regulationId: "r1", status: "DRAF" });
    for (const metode of Object.values(change)) expect(metode).not.toHaveBeenCalled();
  });
});
