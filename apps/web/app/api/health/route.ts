import { catatGalat } from "@/lib/log/galat";
import { getPrisma } from "@/lib/prisma";

// Publik tanpa sesi: dipakai pemeriksaan kesehatan container dan uji asap.
// Hanya melaporkan sehat atau tidak; rincian galat tidak pernah ikut dikirim.
export const dynamic = "force-dynamic";

const header = { "Cache-Control": "no-store" };

export async function GET(): Promise<Response> {
  try {
    await getPrisma().$queryRaw`SELECT 1`;
    return Response.json({ status: "ok" }, { headers: header });
  } catch (error) {
    catatGalat("Basis data tidak menjawab", error);
    return Response.json({ status: "unavailable" }, { status: 503, headers: header });
  }
}
