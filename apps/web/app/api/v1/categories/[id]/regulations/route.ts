import { jagaRoute } from "@/lib/akses/jaga-route";
import { petakanRegulasi } from "@/lib/api/daftar-regulasi";
import { bacaQueryKosong } from "@/lib/api/detail-regulasi";
import { buatMasalah, galatInternal } from "@/lib/api/masalah";
import { galatQuery } from "@/lib/api/validasi";
import { findCategoryById } from "@/lib/data/categories";
import { getRegulationsByCategory } from "@/lib/data/regulations";
import { todayInJakarta } from "@/lib/domain/tanggal";
import { skemaIdKategori } from "@/lib/skema";

// F-01: daftar regulasi pada satu kategori. Syaratnya "masuk" (bukan "admin" seperti
// route kategori lain) karena ini membaca regulasi, bukan mengelola kategori.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const jaga = await jagaRoute("masuk", request, "problem");
  if ("respons" in jaga) return jaga.respons;

  try {
    // ID berformat salah diperlakukan sama dengan ID yang tidak ada.
    const tidakDitemukan = () => buatMasalah("not-found", request, { detail: "Kategori tidak ditemukan." });
    const id = skemaIdKategori.safeParse((await params).id);
    if (!id.success) return tidakDitemukan();

    const query = bacaQueryKosong(new URL(request.url).searchParams);
    if (!query.success) return galatQuery(query.error, request);

    const kategori = await findCategoryById(id.data);
    if (!kategori) return tidakDitemukan();
    // Slug dari database selalu terisi; argumen kosong akan berarti semua regulasi.
    const daftar = await getRegulationsByCategory(kategori.slug);
    return Response.json(
      { data: petakanRegulasi(daftar, todayInJakarta(new Date())) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return galatInternal(request, "Galat daftar regulasi per kategori", error);
  }
}
