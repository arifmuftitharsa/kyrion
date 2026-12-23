import "server-only";
import type { Prisma, ResponseType } from "@/generated/prisma/client";
import { catatAudit } from "@/lib/data/audit";
import { getPrisma } from "@/lib/prisma";

// Percakapan asisten (F-43). Pemilik dan hapus lunak ada di where: percakapan orang lain
// atau yang dihapus pemilik diperlakukan sama dengan tidak ada (F-22). Hapus oleh Admin
// (deletedByAdminAt) tidak memengaruhi sisi pemilik.

const MAKS_RIWAYAT = 6;
// Sama dengan CHECK conversations_title_len_check.
const MAKS_JUDUL = 120;

const milik = (userId: string, percakapanId: string) => ({ id: percakapanId, ownerId: userId, deletedByOwnerAt: null });

export async function cariPercakapanMilik(userId: string, percakapanId: string) {
  return getPrisma().conversation.findFirst({
    where: milik(userId, percakapanId),
    select: { id: true, title: true },
  });
}

// shortcut: semua baris diambil tanpa paginasi; tambahkan bila daftar seorang pengguna menjadi panjang.
/** Yang belum dihapus pemilik, terbaru dulu; hapus oleh Admin tidak berpengaruh. */
export async function daftarPercakapanMilik(userId: string) {
  return getPrisma().conversation.findMany({
    where: { ownerId: userId, deletedByOwnerAt: null },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, updatedAt: true },
  });
}

/**
 * Maksimal 6 pesan terakhir, lama ke baru; [] bila percakapan bukan milik userId atau sudah dihapus.
 * id (uuidv7) memecah seri createdAt yang sama.
 */
export async function riwayatTerakhir(userId: string, percakapanId: string) {
  const terbaru = await getPrisma().message.findMany({
    // conversationId eksplisit agar indeks (conversation_id, created_at) terpakai.
    where: { conversationId: percakapanId, conversation: milik(userId, percakapanId) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MAKS_RIWAYAT,
    select: { role: true, content: true, responseType: true },
  });
  return terbaru.reverse();
}

export interface GiliranBaru {
  userId: string;
  percakapanId: string;
  /** true = percakapan belum ada dan dibuat di transaksi ini dengan percakapanId. */
  percakapanBaru: boolean;
  pertanyaan: string;
  jawaban: {
    responseType: ResponseType;
    content: string;
    /** Sudah divalidasi pemanggil. */
    citations: Prisma.InputJsonArray;
    responseMs: number;
  };
}

/** Menyimpan pertanyaan dan jawaban sekaligus. false = percakapan bukan milik userId atau sudah dihapus. */
export async function simpanGiliran(g: GiliranBaru): Promise<boolean> {
  return getPrisma().$transaction(async (tx) => {
    if (g.percakapanBaru) {
      // Array.from memotong per code point, seperti char_length di DB.
      const title = Array.from(g.pertanyaan).slice(0, MAKS_JUDUL).join("");
      await tx.conversation.create({ data: { id: g.percakapanId, ownerId: g.userId, title } });
    } else {
      // Cek ulang dan naikkan updatedAt dalam satu pernyataan: baris terkunci sampai commit,
      // jadi hapus lunak tidak bisa menyelip di antara cek dan sisip.
      const { count } = await tx.conversation.updateMany({
        where: milik(g.userId, g.percakapanId),
        data: { updatedAt: new Date() },
      });
      if (count === 0) return false;
    }

    // Dua create berurutan (bukan createMany) agar id pesan pengguna selalu lebih dulu.
    await tx.message.create({
      data: { conversationId: g.percakapanId, role: "PENGGUNA", content: g.pertanyaan },
    });
    await tx.message.create({
      data: { conversationId: g.percakapanId, role: "ASISTEN", ...g.jawaban },
    });
    return true;
  });
}

// Bentuk pesan yang ditampilkan, lama ke baru.
const TAMPIL_PESAN = {
  orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
  select: { id: true, role: true, responseType: true, content: true, citations: true },
};

/** Semua pesan satu percakapan, lama ke baru; [] bila bukan milik userId atau sudah dihapus. */
export async function daftarPesan(userId: string, percakapanId: string) {
  return getPrisma().message.findMany({
    where: { conversationId: percakapanId, conversation: milik(userId, percakapanId) },
    ...TAMPIL_PESAN,
  });
}

// Fungsi sisi Admin di bawah: pemanggil wajib sudah lolos wajibAdmin().

const tampilBagiAdmin = (percakapanId: string) => ({ id: percakapanId, deletedByAdminAt: null });

// shortcut: semua baris diambil tanpa paginasi; tambahkan bila daftar percakapan menjadi panjang.
/** Semua percakapan yang belum dihapus Admin, termasuk yang sudah dihapus pemilik. */
export async function daftarPercakapanAdmin() {
  return getPrisma().conversation.findMany({
    where: { deletedByAdminAt: null },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, updatedAt: true, deletedByOwnerAt: true, owner: { select: { email: true } } },
  });
}

export async function adaPercakapanAdmin(percakapanId: string): Promise<boolean> {
  const ada = await getPrisma().conversation.findFirst({ where: tampilBagiAdmin(percakapanId), select: { id: true } });
  return ada !== null;
}

/**
 * Mencatat audit lalu membaca pesan dalam satu transaksi (F-47, F-15): bila audit gagal, tidak ada
 * isi yang dikembalikan. null = tidak ada atau sudah dihapus Admin, tanpa audit.
 */
export async function bacaPercakapanAdmin(adminId: string, percakapanId: string, alasan: string) {
  return getPrisma().$transaction(async (tx) => {
    const ada = await tx.conversation.findFirst({ where: tampilBagiAdmin(percakapanId), select: { id: true } });
    if (!ada) return null;

    await catatAudit(tx, {
      actorId: adminId,
      action: "BUKA_PERCAKAPAN",
      objectType: "conversation",
      objectId: percakapanId,
      keterangan: alasan,
    });
    return tx.message.findMany({ where: { conversationId: percakapanId }, ...TAMPIL_PESAN });
  });
}

// Kedua hapus memakai $executeRaw: updateMany Prisma ikut menaikkan updatedAt (@updatedAt),
// sehingga hapus di satu sisi mengubah urutan daftar di sisi lain.

/** false = bukan milik userId, tidak ada, atau sudah dihapus pemilik. */
export async function hapusPercakapanMilik(userId: string, percakapanId: string): Promise<boolean> {
  const jumlah = await getPrisma().$executeRaw`
    UPDATE conversations SET deleted_at = now()
    WHERE id = ${percakapanId}::uuid AND owner_id = ${userId}::uuid AND deleted_at IS NULL`;
  return jumlah > 0;
}

/**
 * Menyembunyikan dari semua Admin dan mencatat audit dalam satu transaksi (F-15).
 * Pemanggil wajib sudah lolos wajibAdmin(). false = tidak ada atau sudah dihapus Admin.
 */
export async function hapusPercakapanSisiAdmin(adminId: string, percakapanId: string): Promise<boolean> {
  return getPrisma().$transaction(async (tx) => {
    const jumlah = await tx.$executeRaw`
      UPDATE conversations SET deleted_by_admin_at = now()
      WHERE id = ${percakapanId}::uuid AND deleted_by_admin_at IS NULL`;
    if (jumlah === 0) return false;

    await catatAudit(tx, {
      actorId: adminId,
      action: "PENGHAPUSAN",
      objectType: "conversation",
      objectId: percakapanId,
    });
    return true;
  });
}
