import type { Prisma } from "@/generated/prisma/client";

// Tanpa "server-only": berkas ini hanya mengimpor tipe dan selalu menerima tx dari pemanggil.

/**
 * Memasukkan versi yang baru disahkan ke antrean indeks (F-44), dalam transaksi pengesahan yang sama
 * agar keduanya sama-sama tersimpan atau sama-sama batal. Satu baris per versi (version_id unik).
 */
export async function enqueueIndeks(tx: Prisma.TransactionClient, versionId: string): Promise<void> {
  await tx.indexJob.create({ data: { versionId } });
}
