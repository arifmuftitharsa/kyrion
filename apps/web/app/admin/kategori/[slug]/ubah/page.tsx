import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { gantiNamaKategori } from "@/app/admin/kategori/actions";
import FormKategori from "@/components/FormKategori";
import Halaman from "@/components/Halaman";
import KepalaHalaman from "@/components/KepalaHalaman";
import { getAdminCategoryBySlug } from "@/lib/data/categories";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Rename category | Kyrion" };

export default async function HalamanGantiNamaKategori({ params }: PageProps<"/admin/kategori/[slug]/ubah">) {
  await wajibAdmin();
  const category = await getAdminCategoryBySlug((await params).slug);
  if (!category) notFound();

  return (
    <Halaman>
      <KepalaHalaman judul="Rename category" kembali={{ href: "/admin/kategori", label: "Categories" }} />
      <FormKategori
        aksi={gantiNamaKategori.bind(null, category.id)}
        nilaiAwal={{ name: category.name }}
        labelTombol="Save changes"
        batal="/admin/kategori"
      />
    </Halaman>
  );
}
