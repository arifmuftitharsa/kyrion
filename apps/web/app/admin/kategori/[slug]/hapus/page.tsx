import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hapusKategori } from "@/app/admin/kategori/actions";
import Halaman from "@/components/Halaman";
import KartuDitolak from "@/components/KartuDitolak";
import KartuKonfirmasi from "@/components/KartuKonfirmasi";
import KepalaHalaman from "@/components/KepalaHalaman";
import type { BarisRincian } from "@/components/Rincian";
import { getAdminCategoryBySlug } from "@/lib/data/categories";
import { kategoriBolehDihapus, pesanTolakHapusKategori } from "@/lib/domain/kategori";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Delete category | Kyrion" };

const DAFTAR = "/admin/kategori";

export default async function HalamanHapusKategori({ params }: PageProps<"/admin/kategori/[slug]/hapus">) {
  await wajibAdmin();
  const category = await getAdminCategoryBySlug((await params).slug);
  if (!category) notFound();

  const boleh = kategoriBolehDihapus(category.regulationCount);
  const data: BarisRincian[] = [
    ["Kategori", category.name],
    ["Dipakai", `${category.regulationCount} regulasi`],
  ];

  return (
    <Halaman>
      <KepalaHalaman
        judul={boleh ? "Delete category?" : "Delete category"}
        kembali={{ href: DAFTAR, label: "Categories" }}
      />
      {boleh ? (
        <KartuKonfirmasi
          data={data}
          akibat="Kategori ini dihapus permanen."
          aksi={hapusKategori.bind(null, category.id)}
          ragam="bahaya"
          ikon="trash-2"
          labelTombol="Delete category"
          labelProses="Deleting…"
          batal={DAFTAR}
        />
      ) : (
        <KartuDitolak data={data} sebab={pesanTolakHapusKategori(category.regulationCount)} kembali={DAFTAR} />
      )}
    </Halaman>
  );
}
