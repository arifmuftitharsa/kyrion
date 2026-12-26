import { jagaRoute } from "@/lib/akses/jaga-route";
import { bacaQueryKosong, petakanDetailRegulasi } from "@/lib/api/detail-regulasi";
import { buatMasalah, galatInternal } from "@/lib/api/masalah";
import { galatQuery } from "@/lib/api/validasi";
import { getRegulationBySlug } from "@/lib/data/regulations";
import { todayInJakarta } from "@/lib/domain/tanggal";
import { skemaSlugRegulasi } from "@/lib/skema";

// F-02: detail satu regulasi beserta linimasa versinya.
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const jaga = await jagaRoute("masuk", request, "problem");
  if ("respons" in jaga) return jaga.respons;
  const { slug } = await params;

  // Slug berformat salah diperlakukan sama dengan slug yang tidak ada.
  const tidakDitemukan = () => buatMasalah("not-found", request, { detail: "Regulasi tidak ditemukan." });
  if (!skemaSlugRegulasi.safeParse(slug).success) return tidakDitemukan();

  const query = bacaQueryKosong(new URL(request.url).searchParams);
  if (!query.success) return galatQuery(query.error, request);

  try {
    const regulasi = await getRegulationBySlug(slug);
    if (!regulasi) return tidakDitemukan();
    return Response.json(
      { data: petakanDetailRegulasi(regulasi, todayInJakarta(new Date())) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return galatInternal(request, "Galat detail regulasi", error);
  }
}
