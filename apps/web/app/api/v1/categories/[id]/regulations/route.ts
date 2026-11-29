import { jagaRoute } from "@/lib/akses/jaga-route";
import { petakanRegulasi, susunGalatField } from "@/lib/api/daftar-regulasi";
import { bacaQueryKosong } from "@/lib/api/detail-regulasi";
import { buatMasalah } from "@/lib/api/masalah";
import { findCategoryById } from "@/lib/data/categories";
import { getRegulationsByCategory } from "@/lib/data/regulations";
import { todayInJakarta } from "@/lib/domain/tanggal";
import { skemaIdKategori } from "@/lib/skema";

// F-01: daftar regulasi pada satu kategori. Syaratnya "masuk" (bukan "admin" seperti
// route kategori lain) karena ini membaca regulasi, bukan mengelola kategori.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const jaga = await jagaRoute("masuk", request, "problem");
  if ("respons" in jaga) return jaga.respons;

  try {
    // ID berformat salah diperlakukan sama dengan ID yang tidak ada.
    const tidakDitemukan = () =>
      buatMasalah("not-found", request, { detail: "Kategori tidak ditemukan." });
    const id = skemaIdKategori.safeParse((await params).id);
    if (!id.success) return tidakDitemukan();

    const query = bacaQueryKosong(new URL(request.url).searchParams);
    if (!query.success) {
      return buatMasalah("validation-error", request, {
        detail: "Parameter query tidak valid.",
        errors: susunGalatField(query.error),
      });
    }

    const kategori = await findCategoryById(id.data);
    if (!kategori) return tidakDitemukan();
    // Slug dari database selalu terisi; argumen kosong akan berarti semua regulasi.
    const daftar = await getRegulationsByCategory(kategori.slug);
    return Response.json(
      { data: petakanRegulasi(daftar, todayInJakarta(new Date())) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    // Hanya nama galat yang dicatat: pesan atau stack bisa membawa jejak data.
    console.error(
      "Galat daftar regulasi per kategori:",
      error instanceof Error ? error.name : "galat tidak dikenal",
    );
    return buatMasalah("internal-error", request);
  }
}
