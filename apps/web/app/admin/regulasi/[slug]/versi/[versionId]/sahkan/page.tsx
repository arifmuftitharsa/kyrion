import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sahkanVersi } from "@/app/admin/regulasi/[slug]/versi/actions";
import { rincianVersi } from "@/app/admin/regulasi/[slug]/versi/rincian-versi";
import Halaman from "@/components/Halaman";
import Ikon from "@/components/Ikon";
import KartuDitolak from "@/components/KartuDitolak";
import KartuKonfirmasi from "@/components/KartuKonfirmasi";
import KepalaHalaman from "@/components/KepalaHalaman";
import TautanTombol from "@/components/TautanTombol";
import { getAdminRegulationBySlug } from "@/lib/data/regulations";
import { findVersion, getAdminVersions, getPenandaVersi } from "@/lib/data/versions";
import { PERNAH_DISAHKAN } from "@/lib/domain/versi";
import { alasanTolakSahkan, pesanTolakSahkan } from "@/lib/domain/versi-admin";
import { skemaIdVersi } from "@/lib/skema";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Sahkan versi | Kyrion" };

type Props = PageProps<"/admin/regulasi/[slug]/versi/[versionId]/sahkan">;

export default async function HalamanSahkanVersi({ params }: Props) {
  await wajibAdmin();
  const { slug, versionId } = await params;
  const regulation = await getAdminRegulationBySlug(slug);
  if (!regulation || !skemaIdVersi.safeParse(versionId).success) notFound();
  // Penanda dibaca SEBELUM versi: bila versi diedit di antaranya, penanda basi dan pengesahan gagal aman.
  const penanda = await getPenandaVersi(regulation.id, versionId);
  const version = await findVersion(regulation.id, versionId);
  if (!penanda || !version) notFound();

  const saudara = await getAdminVersions(regulation.id);
  const alasan = alasanTolakSahkan({
    status: version.status,
    berkasLengkap: Boolean(version.fileKey && version.fileName && version.fileSize !== null),
    tanggalKembar: saudara.some(
      (v) =>
        v.id !== version.id &&
        PERNAH_DISAHKAN.includes(v.status) &&
        v.effectiveDate === version.effectiveDate,
    ),
  });
  const daftar = `/admin/regulasi/${regulation.slug}/versi`;
  const data = rincianVersi(regulation.name, version);

  return (
    <Halaman>
      <KepalaHalaman
        judul={`Sahkan versi ${version.versionNumber}${alasan ? "" : "?"}`}
        bahasa="id"
        kembali={{ href: daftar, label: regulation.name, bahasa: "id" }}
      />
      {alasan ? (
        <KartuDitolak
          data={data}
          sebab={pesanTolakSahkan(alasan, version.status)}
          kembali={daftar}
          perbaikan={
            alasan === "TANPA_BERKAS" && (
              <TautanTombol href={`${daftar}/${version.id}/ubah`} ragam="utama" diFormulir>
                <Ikon nama="file-up" />
                Add file
              </TautanTombol>
            )
          }
        />
      ) : (
        <KartuKonfirmasi
          data={data}
          akibat="Setelah disahkan, versi ini tidak dapat diubah, dihapus, atau dibatalkan."
          aksi={sahkanVersi.bind(null, regulation.id, version.id, penanda)}
          ragam="utama"
          ikon="stamp"
          labelTombol="Sahkan versi"
          labelProses="Mengesahkan…"
          lang="id"
          batal={daftar}
        />
      )}
    </Halaman>
  );
}
