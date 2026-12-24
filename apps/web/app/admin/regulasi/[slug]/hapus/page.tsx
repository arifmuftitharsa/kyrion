import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hapusRegulasi } from "@/app/admin/regulasi/actions";
import Halaman from "@/components/Halaman";
import KartuDitolak from "@/components/KartuDitolak";
import KartuKonfirmasi from "@/components/KartuKonfirmasi";
import KepalaHalaman from "@/components/KepalaHalaman";
import type { BarisRincian } from "@/components/Rincian";
import { getAdminRegulationBySlug } from "@/lib/data/regulations";
import { pesanTolakHapus, regulasiBolehDihapus } from "@/lib/domain/regulasi";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Delete regulation | Kyrion" };

const DAFTAR = "/admin/regulasi";

export default async function HalamanHapusRegulasi({ params }: PageProps<"/admin/regulasi/[slug]/hapus">) {
  await wajibAdmin();
  const regulation = await getAdminRegulationBySlug((await params).slug);
  if (!regulation) notFound();

  const boleh = regulasiBolehDihapus(regulation.versionCount);
  const data: BarisRincian[] = [
    ["Regulasi", regulation.name],
    ["Kategori", regulation.category],
  ];

  return (
    <Halaman>
      <KepalaHalaman
        judul={boleh ? "Delete regulation?" : "Delete regulation"}
        kembali={{ href: DAFTAR, label: "Manage regulations" }}
      />
      {boleh ? (
        <KartuKonfirmasi
          data={data}
          akibat="Regulasi ini dihapus permanen."
          aksi={hapusRegulasi.bind(null, regulation.id)}
          ragam="bahaya"
          ikon="trash-2"
          labelTombol="Delete regulation"
          labelProses="Deleting…"
          batal={DAFTAR}
        />
      ) : (
        <KartuDitolak data={data} sebab={pesanTolakHapus(regulation.versionCount)} kembali={DAFTAR} />
      )}
    </Halaman>
  );
}
