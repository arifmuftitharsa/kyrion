import { jagaRoute } from "@/lib/akses/jaga-route";
import { bacaQueryRegulasi, petakanRegulasi } from "@/lib/api/daftar-regulasi";
import { galatInternal } from "@/lib/api/masalah";
import { galatQuery } from "@/lib/api/validasi";
import { getRegulationsByCategory } from "@/lib/data/regulations";
import { todayInJakarta } from "@/lib/domain/tanggal";

// F-01: daftar regulasi beserta versi yang berlaku hari ini.
export async function GET(request: Request): Promise<Response> {
  const jaga = await jagaRoute("masuk", request, "problem");
  if ("respons" in jaga) return jaga.respons;
  const query = bacaQueryRegulasi(new URL(request.url).searchParams);
  if (!query.success) return galatQuery(query.error, request);

  try {
    const daftar = await getRegulationsByCategory(query.data.category);
    return Response.json(
      { data: petakanRegulasi(daftar, todayInJakarta(new Date())) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return galatInternal(request, "Galat daftar regulasi", error);
  }
}
