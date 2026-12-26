import { jagaRoute } from "@/lib/akses/jaga-route";
import { galatInternal } from "@/lib/api/masalah";
import { petakanSesi } from "@/lib/api/sesi";
import { daftarSesiAktif } from "@/lib/data/sesi";

// Sesi aktif milik sendiri. Token, ipAddress, dan userAgent tidak pernah dipilih
// di query maupun dikirim.
export async function GET(request: Request): Promise<Response> {
  const jaga = await jagaRoute("masuk", request, "problem");
  if ("respons" in jaga) return jaga.respons;
  const { sesi } = jaga;

  try {
    const baris = await daftarSesiAktif(sesi.userId, new Date());
    return Response.json(
      { data: baris.map((b) => petakanSesi(b, sesi.sesiId)) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return galatInternal(request, "Galat daftar sesi", error);
  }
}
