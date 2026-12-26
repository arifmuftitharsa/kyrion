import { revalidatePath } from "next/cache";
import { jagaRoute } from "@/lib/akses/jaga-route";
import { kumpulkanQuery } from "@/lib/api/daftar-regulasi";
import { buatMasalah, galatInternal } from "@/lib/api/masalah";
import { periksaOrigin } from "@/lib/api/origin";
import { bacaJson, galatQuery, galatValidasi } from "@/lib/api/validasi";
import { invalidasiKategori } from "@/lib/cache/kategori";
import { createCategory, getAdminCategoryBySlug, getCategoryPage, isCategorySlugTaken } from "@/lib/data/categories";
import { CategorySlugTakenError } from "@/lib/domain/kategori";
import { createSlug } from "@/lib/domain/slug";
import { skemaKategoriBaru, skemaKueriKategori } from "@/lib/skema";

// Daftar kategori berpaginasi untuk pengelolaan, termasuk kategori kosong.
export async function GET(request: Request): Promise<Response> {
  const jaga = await jagaRoute("admin", request, "problem");
  if ("respons" in jaga) return jaga.respons;
  const query = skemaKueriKategori.safeParse(kumpulkanQuery(new URL(request.url).searchParams));
  if (!query.success) return galatQuery(query.error, request);

  try {
    const { page, limit } = query.data;
    const { data, total } = await getCategoryPage(page, limit);
    return Response.json({ data, meta: { page, limit, total } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return galatInternal(request, "Galat daftar kategori", error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const tolakOrigin = periksaOrigin(request);
    if (tolakOrigin) return tolakOrigin;
    const jaga = await jagaRoute("admin", request, "problem");
    if ("respons" in jaga) return jaga.respons;

    const body = await bacaJson(request);
    if (!body.ok) return body.res;
    const masukan = skemaKategoriBaru.safeParse(body.data);
    if (!masukan.success) return galatValidasi(masukan.error, request);

    const { name } = masukan.data;
    const slug = createSlug(name);
    if (slug === "") {
      const pesan = "Nama harus mengandung huruf atau angka";
      return buatMasalah("unprocessable-content", request, {
        detail: "Isi permintaan tidak lolos validasi.",
        errors: [{ field: "name", message: pesan }],
      });
    }

    const slugBentrok = () =>
      buatMasalah("state-conflict", request, { detail: "Kategori dengan nama serupa sudah ada." });
    if (await isCategorySlugTaken(slug)) return slugBentrok();
    try {
      await createCategory(name, slug);
    } catch (e) {
      // Slug bisa direbut request lain setelah pra-cek.
      if (e instanceof CategorySlugTakenError) return slugBentrok();
      throw e;
    }

    // Sama dengan Server Action kategori; dipanggil segera setelah tulis berhasil.
    revalidatePath("/", "layout");
    invalidasiKategori();
    const kategori = await getAdminCategoryBySlug(slug);
    if (!kategori) throw new Error("Kategori baru tidak ditemukan.");
    const { id } = kategori;
    return Response.json(
      { data: { id, name: kategori.name, slug: kategori.slug } },
      {
        status: 201,
        headers: { Location: `/api/v1/categories/${id}`, "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    return galatInternal(request, "Galat tambah kategori", error);
  }
}
