import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { enqueueIndeks } from "./antrean-indeks";

function buatTx(create = vi.fn().mockResolvedValue({})) {
  return { tx: { indexJob: { create } } as unknown as Prisma.TransactionClient, create };
}

const VID = "0198a3a0-0000-7000-8000-000000000001";

describe("enqueueIndeks", () => {
  it("membuat satu baris antrean hanya dengan versionId (status awal dari default DB)", async () => {
    const { tx, create } = buatTx();
    await enqueueIndeks(tx, VID);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({ data: { versionId: VID } });
  });

  it("galat dari create merambat ke pemanggil", async () => {
    const { tx } = buatTx(vi.fn().mockRejectedValue(new Error("gagal")));
    await expect(enqueueIndeks(tx, VID)).rejects.toThrow("gagal");
  });
});
