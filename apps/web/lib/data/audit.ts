import type { AuditAction, Prisma } from "@/generated/prisma/client";

// Tanpa "server-only": berkas ini hanya mengimpor tipe dan selalu menerima tx dari pemanggil.
// Log audit hanya ditambah: sengaja tidak ada fungsi ubah atau hapus.

/** Jenis objek yang dikenal (kolom object_type berupa teks bebas di DB). */
export type ObjectTypeAudit = "version" | "regulation" | "category" | "conversation";

export interface EntriAudit {
  actorId: string;
  action: AuditAction;
  objectType: ObjectTypeAudit;
  objectId: string;
  /** Teks pendek non-rahasia, mis. nama regulasi dan nomor versi, atau alasan Admin membuka percakapan. */
  keterangan?: string;
}

/** Menerima tx dari pemanggil agar log ditulis dalam transaksi yang sama dengan perubahannya. */
export async function catatAudit(tx: Prisma.TransactionClient, entri: EntriAudit): Promise<void> {
  // Field ditulis satu per satu (tanpa spread): properti lain di objek pemanggil tidak sampai ke Prisma.
  await tx.auditLog.create({
    data: {
      actorId: entri.actorId,
      action: entri.action,
      objectType: entri.objectType,
      objectId: entri.objectId,
      keterangan: entri.keterangan ?? null,
    },
  });
}
