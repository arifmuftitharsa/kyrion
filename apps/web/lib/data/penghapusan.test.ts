import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { isiTransaksiHapusKategoriKosong, isiTransaksiHapusRegulasi } from "./penghapusan";

const ID = "0198a3a0-0000-7000-8000-000000000001";
const audit = { actorId: "0198a3a0-0000-7000-8000-000000000009", keterangan: "Pedoman Akademik" };

function buatTx(
  o: { hapusReg?: ReturnType<typeof vi.fn>; hapusKat?: ReturnType<typeof vi.fn>; log?: ReturnType<typeof vi.fn> } = {},
) {
  const regDelete = o.hapusReg ?? vi.fn().mockResolvedValue({});
  const katDeleteMany = o.hapusKat ?? vi.fn().mockResolvedValue({ count: 1 });
  const logCreate = o.log ?? vi.fn().mockResolvedValue({});
  const tx = {
    regulation: { delete: regDelete },
    category: { deleteMany: katDeleteMany },
    auditLog: { create: logCreate },
  } as unknown as Prisma.TransactionClient;
  return { tx, regDelete, katDeleteMany, logCreate };
}

describe("isiTransaksiHapusRegulasi", () => {
  it("menghapus regulasi lalu mencatat PENGHAPUSAN objectType regulation", async () => {
    const { tx, regDelete, logCreate } = buatTx();
    await isiTransaksiHapusRegulasi(tx, ID, audit);
    expect(regDelete).toHaveBeenCalledWith({ where: { id: ID } });
    expect(logCreate).toHaveBeenCalledWith({
      data: {
        actorId: audit.actorId,
        action: "PENGHAPUSAN",
        objectType: "regulation",
        objectId: ID,
        keterangan: audit.keterangan,
      },
    });
  });

  it("galat penghapusan merambat apa adanya dan log tidak ditulis", async () => {
    const galat = Object.assign(new Error("fk"), { code: "P2003" });
    const { tx, logCreate } = buatTx({ hapusReg: vi.fn().mockRejectedValue(galat) });
    await expect(isiTransaksiHapusRegulasi(tx, ID, audit)).rejects.toBe(galat);
    expect(logCreate).not.toHaveBeenCalled();
  });

  it("galat log merambat (transaksi pemanggil dibatalkan)", async () => {
    const { tx } = buatTx({ log: vi.fn().mockRejectedValue(new Error("log gagal")) });
    await expect(isiTransaksiHapusRegulasi(tx, ID, audit)).rejects.toThrow("log gagal");
  });
});

describe("isiTransaksiHapusKategoriKosong", () => {
  it("hanya menghapus kategori tanpa regulasi, lalu mencatat PENGHAPUSAN objectType category", async () => {
    const { tx, katDeleteMany, logCreate } = buatTx();
    expect(await isiTransaksiHapusKategoriKosong(tx, ID, audit)).toBe(true);
    expect(katDeleteMany).toHaveBeenCalledWith({ where: { id: ID, regulations: { none: {} } } });
    expect(logCreate).toHaveBeenCalledWith({
      data: {
        actorId: audit.actorId,
        action: "PENGHAPUSAN",
        objectType: "category",
        objectId: ID,
        keterangan: audit.keterangan,
      },
    });
  });

  it("count 0 mengembalikan false tanpa log", async () => {
    const { tx, logCreate } = buatTx({ hapusKat: vi.fn().mockResolvedValue({ count: 0 }) });
    expect(await isiTransaksiHapusKategoriKosong(tx, ID, audit)).toBe(false);
    expect(logCreate).not.toHaveBeenCalled();
  });

  it("galat penghapusan (P2003) merambat apa adanya tanpa log", async () => {
    const galat = Object.assign(new Error("fk"), { code: "P2003" });
    const { tx, logCreate } = buatTx({ hapusKat: vi.fn().mockRejectedValue(galat) });
    await expect(isiTransaksiHapusKategoriKosong(tx, ID, audit)).rejects.toBe(galat);
    expect(logCreate).not.toHaveBeenCalled();
  });
});
