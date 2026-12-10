import type { Prisma } from "@/generated/prisma/client";
import { catatAudit } from "./audit";
import type { PelakuAudit } from "./versi-tulis";

// Tanpa "server-only": berkas ini hanya mengimpor tipe Prisma dan selalu menerima tx dari
// pemanggil. Galat Prisma (P2003, P2025) dibiarkan merambat apa adanya; pemanggil yang menerjemahkannya.

/** Hapus regulasi lalu catat PENGHAPUSAN (F-15) dalam transaksi yang sama; galat penghapusan membatalkan log. */
export async function isiTransaksiHapusRegulasi(
  tx: Prisma.TransactionClient,
  id: string,
  audit: PelakuAudit,
): Promise<void> {
  await tx.regulation.delete({ where: { id } });
  await catatAudit(tx, {
    actorId: audit.actorId,
    action: "PENGHAPUSAN",
    objectType: "regulation",
    objectId: id,
    keterangan: audit.keterangan,
  });
}

/**
 * Hapus kategori hanya bila kosong; mengembalikan false (tanpa log) bila tidak ada baris terhapus,
 * agar pemanggil membedakan "tidak ada" dari "masih dipakai".
 */
export async function isiTransaksiHapusKategoriKosong(
  tx: Prisma.TransactionClient,
  id: string,
  audit: PelakuAudit,
): Promise<boolean> {
  const { count } = await tx.category.deleteMany({ where: { id, regulations: { none: {} } } });
  if (count === 0) return false;
  await catatAudit(tx, {
    actorId: audit.actorId,
    action: "PENGHAPUSAN",
    objectType: "category",
    objectId: id,
    keterangan: audit.keterangan,
  });
  return true;
}
