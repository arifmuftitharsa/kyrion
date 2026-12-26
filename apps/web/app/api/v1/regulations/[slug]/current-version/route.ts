import { jagaRoute } from "@/lib/akses/jaga-route";
import { buatMasalah, galatInternal } from "@/lib/api/masalah";
import { galatQuery } from "@/lib/api/validasi";
import { bacaQueryVersiBerlaku, petakanVersiBerlakuPadaTanggal } from "@/lib/api/versi-berlaku";
import { getRegulationBySlug } from "@/lib/data/regulations";
import { todayInJakarta } from "@/lib/domain/tanggal";
import { skemaSlugRegulasi } from "@/lib/skema";

// F-03: versi regulasi yang berlaku pada tanggal acuan (default: hari ini WIB).
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const jaga = await jagaRoute("masuk", request, "problem");
  if ("respons" in jaga) return jaga.respons;
  const { slug } = await params;

  // Slug berformat salah diperlakukan sama dengan slug yang tidak ada, dan diutamakan atas query.
  const tidakDitemukan = () => buatMasalah("not-found", request, { detail: "Regulasi tidak ditemukan." });
  if (!skemaSlugRegulasi.safeParse(slug).success) return tidakDitemukan();

  const query = bacaQueryVersiBerlaku(new URL(request.url).searchParams);
  if (!query.success) return galatQuery(query.error, request);

  try {
    const regulasi = await getRegulationBySlug(slug);
    if (!regulasi) return tidakDitemukan();
    const date = query.data.date ?? todayInJakarta(new Date());
    return Response.json(
      { data: petakanVersiBerlakuPadaTanggal(regulasi, date) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return galatInternal(request, "Galat versi berlaku", error);
  }
}
