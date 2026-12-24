import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ubahRegulasi } from "@/app/admin/regulasi/actions";
import FormRegulasi from "@/components/FormRegulasi";
import Halaman from "@/components/Halaman";
import KepalaHalaman from "@/components/KepalaHalaman";
import { getCategoryOptions } from "@/lib/data/categories";
import { getAdminRegulationBySlug } from "@/lib/data/regulations";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Edit regulation | Kyrion" };

export default async function HalamanUbahRegulasi({ params }: PageProps<"/admin/regulasi/[slug]/ubah">) {
  await wajibAdmin();
  const regulation = await getAdminRegulationBySlug((await params).slug);
  if (!regulation) notFound();
  const kategori = await getCategoryOptions();

  return (
    <Halaman>
      <KepalaHalaman judul="Edit regulation" kembali={{ href: "/admin/regulasi", label: "Manage regulations" }} />
      <FormRegulasi
        aksi={ubahRegulasi.bind(null, regulation.id)}
        kategori={kategori}
        nilaiAwal={{
          name: regulation.name,
          categoryId: regulation.categoryId,
          description: regulation.description ?? "",
        }}
        labelTombol="Save changes"
        batal="/admin/regulasi"
      />
    </Halaman>
  );
}
