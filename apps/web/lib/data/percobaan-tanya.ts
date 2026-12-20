import "server-only";
import { getPrisma } from "@/lib/prisma";

// Batas laju asisten per pengguna, sama untuk semua peran (F-45). Jendela bergulir.
const BATAS = [
  { jendelaMs: 60_000, maks: 3 },
  { jendelaMs: 24 * 60 * 60 * 1000, maks: 20 },
];
const JENDELA_TERPANJANG_MS = Math.max(...BATAS.map((b) => b.jendelaMs));
// Cukup untuk memeriksa batas terbesar.
const BARIS_DIBACA = Math.max(...BATAS.map((b) => b.maks));

export type HasilPercobaan =
  | { diizinkan: true; percobaanId: string }
  | { diizinkan: false; sisaDetik: number };

/**
 * Sisa tunggu (ms) sampai semua batas longgar; 0 = boleh. Penentu tiap batas adalah percobaan
 * ke-maks terbaru: selama ia masih di dalam jendela, sudah ada maks percobaan di jendela itu.
 */
function sisaTungguMs(terbaruDulu: { createdAt: Date }[], sekarang: Date): number {
  return Math.max(
    0,
    ...BATAS.map(({ jendelaMs, maks }) => {
      const penentu = terbaruDulu[maks - 1];
      return penentu ? penentu.createdAt.getTime() + jendelaMs - sekarang.getTime() : 0;
    }),
  );
}

/**
 * Menghitung lalu mencatat satu percobaan secara atomik per pengguna. Yang ditolak tidak dicatat.
 *
 * Jam: clock_timestamp() dibaca SATU kali SESUDAH kunci didapat, lalu dipakai untuk kedua jendela
 * dan untuk created_at. now() tidak dipakai: nilainya waktu MULAI transaksi, sebelum menunggu kunci,
 * sehingga baris transaksi yang antre tercatat terlalu awal dan jendelanya habis terlalu cepat.
 */
export async function catatPercobaan(userId: string): Promise<HasilPercobaan> {
  return getPrisma().$transaction(
    async (tx) => {
      // Kunci advisory dilepas otomatis saat commit atau rollback. Kuncinya bigint hasil hash
      // id pengguna berawalan nama fitur; tabrakan hash hanya membuat dua pengguna antre.
      const kunci = `percobaan_tanya:${userId}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${kunci}, 0))`;

      const [{ sekarang }] = await tx.$queryRaw<{ sekarang: Date }[]>`
        SELECT clock_timestamp()::timestamptz(3) AS sekarang`;
      const terbaru = await tx.percobaanTanya.findMany({
        where: { userId, createdAt: { gt: new Date(sekarang.getTime() - JENDELA_TERPANJANG_MS) } },
        orderBy: { createdAt: "desc" },
        take: BARIS_DIBACA,
        select: { createdAt: true },
      });

      const sisaMs = sisaTungguMs(terbaru, sekarang);
      if (sisaMs > 0) return { diizinkan: false, sisaDetik: Math.ceil(sisaMs / 1000) };

      const { id } = await tx.percobaanTanya.create({
        data: { userId, createdAt: sekarang },
        select: { id: true },
      });
      return { diizinkan: true, percobaanId: id };
    },
    // Wajib READ COMMITTED: hitungan sesudah menunggu kunci harus melihat baris yang baru di-commit.
    { isolationLevel: "ReadCommitted" },
  );
}
