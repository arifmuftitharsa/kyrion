import "server-only";
import type { UserRole } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";

// Batas laju asisten (F-45). Jendela bergulir; angkanya perkiraan awal, belum disetel dari pemakaian nyata.
const MENIT_MS = 60_000;
const HARI_MS = 24 * 60 * MENIT_MS;
type Batas = { jendelaMs: number; maks: number };

const PER_MENIT: Batas = { jendelaMs: MENIT_MS, maks: 3 };
const BATAS_PRIBADI: Record<UserRole, Batas[]> = {
  SIVITAS: [PER_MENIT, { jendelaMs: HARI_MS, maks: 10 }],
  ADMIN: [PER_MENIT, { jendelaMs: HARI_MS, maks: 20 }],
};
// Gabungan semua Sivitas; Admin tidak kena dan tidak ikut dihitung.
const BATAS_BERSAMA: Batas = { jendelaMs: HARI_MS, maks: 100 };

export type HasilPercobaan =
  | { diizinkan: true; percobaanId: string }
  | { diizinkan: false; sisaDetik: number; batas: "pribadi" | "bersama" };

/**
 * Sisa tunggu (ms) sampai semua batas longgar; 0 = boleh. Penentu tiap batas adalah percobaan
 * ke-maks terbaru: selama ia masih di dalam jendela, sudah ada maks percobaan di jendela itu.
 */
function sisaTungguMs(terbaruDulu: { createdAt: Date }[], batas: Batas[], sekarang: Date): number {
  return Math.max(
    0,
    ...batas.map(({ jendelaMs, maks }) => {
      const penentu = terbaruDulu[maks - 1];
      return penentu ? penentu.createdAt.getTime() + jendelaMs - sekarang.getTime() : 0;
    }),
  );
}

/**
 * Menghitung lalu mencatat satu percobaan secara atomik. Yang ditolak tidak dicatat.
 *
 * Jam: clock_timestamp() dibaca SATU kali SESUDAH kunci didapat, lalu dipakai untuk semua jendela
 * dan untuk created_at. now() tidak dipakai: nilainya waktu MULAI transaksi, sebelum menunggu kunci,
 * sehingga baris transaksi yang antre tercatat terlalu awal dan jendelanya habis terlalu cepat.
 */
export async function catatPercobaan(userId: string, peran: UserRole): Promise<HasilPercobaan> {
  return getPrisma().$transaction(
    async (tx) => {
      // Tepat SATU kunci advisory per transaksi, jadi antar-kunci ini tidak bisa deadlock. Semua
      // Sivitas berbagi satu kunci (mencakup batas pribadi dan bersama); Admin per pengguna.
      // Dilepas otomatis saat commit atau rollback; tabrakan hash hanya membuat transaksi antre.
      const kunci = `percobaan_tanya:${peran === "SIVITAS" ? "bersama" : userId}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${kunci}, 0))`;

      const [{ sekarang }] = await tx.$queryRaw<{ sekarang: Date }[]>`
        SELECT clock_timestamp()::timestamptz(3) AS sekarang`;
      // Cukup baris sebanyak batas terbesar, dalam jendela terpanjang.
      const sisaMenurut = async (milik: { userId: string } | { user: { role: UserRole } }, batas: Batas[]) => {
        const jendelaMs = Math.max(...batas.map((b) => b.jendelaMs));
        const terbaru = await tx.percobaanTanya.findMany({
          where: { ...milik, createdAt: { gt: new Date(sekarang.getTime() - jendelaMs) } },
          orderBy: { createdAt: "desc" },
          take: Math.max(...batas.map((b) => b.maks)),
          select: { createdAt: true },
        });
        return sisaTungguMs(terbaru, batas, sekarang);
      };

      const pribadiMs = await sisaMenurut({ userId }, BATAS_PRIBADI[peran]);
      const bersamaMs = peran === "SIVITAS" ? await sisaMenurut({ user: { role: "SIVITAS" } }, [BATAS_BERSAMA]) : 0;
      const sisaMs = Math.max(pribadiMs, bersamaMs);
      if (sisaMs > 0) {
        const batas = bersamaMs > pribadiMs ? "bersama" : "pribadi";
        return { diizinkan: false, sisaDetik: Math.ceil(sisaMs / 1000), batas };
      }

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
