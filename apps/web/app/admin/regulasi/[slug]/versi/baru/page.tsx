import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { simpanVersi } from "@/app/admin/regulasi/[slug]/versi/actions";
import FormVersi from "@/components/FormVersi";
import Halaman from "@/components/Halaman";
import KepalaHalaman from "@/components/KepalaHalaman";
import { getAdminRegulationBySlug } from "@/lib/data/regulations";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "New version | Kyrion" };

export default async function HalamanTambahVersi({ params }: PageProps<"/admin/regulasi/[slug]/versi/baru">) {
  await wajibAdmin();
  const regulation = await getAdminRegulationBySlug((await params).slug);
  if (!regulation) notFound();
  const daftar = `/admin/regulasi/${regulation.slug}/versi`;

  return (
    <Halaman>
      <KepalaHalaman judul="New version" kembali={{ href: daftar, label: regulation.name, bahasa: "id" }}>
        Versi baru disimpan sebagai Draf dan belum terlihat oleh Sivitas.
      </KepalaHalaman>
      <FormVersi aksi={simpanVersi.bind(null, regulation.id)} labelTombol="Save draft" batal={daftar} />
    </Halaman>
  );
}
