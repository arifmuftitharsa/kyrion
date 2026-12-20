import type { AuditAction, Prisma } from "@/generated/prisma/client";

// Tanpa "server-only": berkas ini hanya mengimpor tipe dan selalu menerima klien dari pemanggil.
// Log audit hanya ditambah dan dibaca: sengaja tidak ada fungsi ubah atau hapus.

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

// shortcut: hanya 200 entri terbaru, tanpa indeks created_at; tambahkan paginasi dan indeks bila entri lama perlu dibaca.
const BATAS_AUDIT = 200;

/** Entri terbaru dulu (F-15 butir 4). actor null = aksi sistem. Pemanggil wajib sudah lolos wajibAdmin(). */
export async function daftarAudit(db: Prisma.TransactionClient) {
  return db.auditLog.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: BATAS_AUDIT,
    select: {
      id: true,
      createdAt: true,
      action: true,
      objectType: true,
      objectId: true,
      keterangan: true,
      actor: { select: { email: true } },
    },
  });
}
