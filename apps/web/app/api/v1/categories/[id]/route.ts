import { revalidatePath } from "next/cache";
import { jagaRoute } from "@/lib/akses/jaga-route";
import { buatMasalah } from "@/lib/api/masalah";
import { periksaOrigin } from "@/lib/api/origin";
import { invalidasiKategori } from "@/lib/cache/kategori";
import { bacaJson, galatValidasi } from "@/lib/api/validasi";
import {
  type AdminCategory,
  deleteEmptyCategory,
  findCategoryById,
  isCategorySlugTaken,
  renameCategory,
} from "@/lib/data/categories";
import {
  CategoryHasRegulationsError,
  CategoryNotFoundError,
  CategorySlugTakenError,
  kategoriBolehDihapus,
  pesanTolakHapusKategori,
} from "@/lib/domain/kategori";
import { createSlug } from "@/lib/domain/slug";
import { skemaIdKategori, skemaKategoriUbah } from "@/lib/skema";

type Konteks = { params: Promise<{ id: string }> };

// ID berformat salah diperlakukan sama dengan ID yang tidak ada.
const tidakDitemukan = (request: Request) =>
  buatMasalah("not-found", request, { detail: "Kategori tidak ditemukan." });

const konflik = (request: Request, detail: string) => buatMasalah("state-conflict", request, { detail });

const galatIsi = (request: Request, field: string, message: string) =>
  buatMasalah("unprocessable-content", request, {
    detail: "Isi permintaan tidak lolos validasi.",
    errors: [{ field, message }],
  });

/** Bentuk publik: field lain milik AdminCategory tidak ikut dikirim. */
const kirimKategori = ({ id, name, slug }: AdminCategory) =>
  Response.json({ data: { id, name, slug } }, { headers: { "Cache-Control": "no-store" } });

function galatInternal(request: Request, label: string, error: unknown): Response {
  // Hanya nama galat yang dicatat: pesan atau stack bisa membawa jejak data.
  console.error(`${label}:`, error instanceof Error ? error.name : "galat tidak dikenal");
  return buatMasalah("internal-error", request);
}

export async function GET(request: Request, { params }: Konteks): Promise<Response> {
  const jaga = await jagaRoute("admin", request, "problem");
  if ("respons" in jaga) return jaga.respons;

  try {
    const id = skemaIdKategori.safeParse((await params).id);
    if (!id.success) return tidakDitemukan(request);
    const kategori = await findCategoryById(id.data);
    return kategori ? kirimKategori(kategori) : tidakDitemukan(request);
  } catch (error) {
    return galatInternal(request, "Galat detail kategori", error);
  }
}

export async function PATCH(request: Request, { params }: Konteks): Promise<Response> {
  try {
    const tolakOrigin = periksaOrigin(request);
    if (tolakOrigin) return tolakOrigin;
    const jaga = await jagaRoute("admin", request, "problem");
    if ("respons" in jaga) return jaga.respons;

    const id = skemaIdKategori.safeParse((await params).id);
    if (!id.success) return tidakDitemukan(request);
    // Dicek sebelum body agar ID yang tidak ada tidak dijawab 409 karena nama bentrok.
    if (!(await findCategoryById(id.data))) return tidakDitemukan(request);

    const body = await bacaJson(request);
    if (!body.ok) return body.res;
    const masukan = skemaKategoriUbah.safeParse(body.data);
    if (!masukan.success) return galatValidasi(masukan.error, request);

    const { name } = masukan.data;
    // refine sudah menolak ini, tetapi tipe hasil skema tetap opsional.
    if (name === undefined) return galatIsi(request, "body", "Kirim minimal satu field untuk diubah");
    const slug = createSlug(name);
    if (slug === "") return galatIsi(request, "name", "Nama harus mengandung huruf atau angka");

    const slugBentrok = () => konflik(request, "Kategori dengan nama serupa sudah ada.");
    if (await isCategorySlugTaken(slug, id.data)) return slugBentrok();
    try {
      await renameCategory(id.data, name, slug);
    } catch (e) {
      // Keadaan bisa berubah oleh request lain setelah pra-cek.
      if (e instanceof CategorySlugTakenError) return slugBentrok();
      if (e instanceof CategoryNotFoundError) return tidakDitemukan(request);
      throw e;
    }

    revalidatePath("/", "layout");
    invalidasiKategori();
    const terbaru = await findCategoryById(id.data);
    return terbaru ? kirimKategori(terbaru) : tidakDitemukan(request);
  } catch (error) {
    return galatInternal(request, "Galat ubah kategori", error);
  }
}

export async function DELETE(request: Request, { params }: Konteks): Promise<Response> {
  try {
    const tolakOrigin = periksaOrigin(request);
    if (tolakOrigin) return tolakOrigin;
    const jaga = await jagaRoute("admin", request, "problem");
    if ("respons" in jaga) return jaga.respons;

    const id = skemaIdKategori.safeParse((await params).id);
    if (!id.success) return tidakDitemukan(request);
    const kategori = await findCategoryById(id.data);
    if (!kategori) return tidakDitemukan(request);
    if (!kategoriBolehDihapus(kategori.regulationCount)) {
      return konflik(request, pesanTolakHapusKategori(kategori.regulationCount));
    }

    try {
      await deleteEmptyCategory(id.data, { actorId: jaga.sesi.userId, keterangan: kategori.name });
    } catch (e) {
      // Regulasi bisa ditambahkan, atau kategori dihapus, oleh request lain setelah pra-cek.
      if (e instanceof CategoryHasRegulationsError) {
        const terbaru = await findCategoryById(id.data);
        return konflik(request, pesanTolakHapusKategori(terbaru?.regulationCount ?? 1));
      }
      if (e instanceof CategoryNotFoundError) return tidakDitemukan(request);
      throw e;
    }

    revalidatePath("/", "layout");
    invalidasiKategori();
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return galatInternal(request, "Galat hapus kategori", error);
  }
}
