import type { Metadata } from "next";
import { hapusVersi } from "@/app/admin/regulasi/[slug]/versi/actions";
import { bacaVersi } from "@/app/admin/regulasi/[slug]/versi/baca-versi";
import { rincianVersi } from "@/app/admin/regulasi/[slug]/versi/rincian-versi";
import Halaman from "@/components/Halaman";
import KartuDitolak from "@/components/KartuDitolak";
import KartuKonfirmasi from "@/components/KartuKonfirmasi";
import KepalaHalaman from "@/components/KepalaHalaman";
import { pesanTolakHapusVersi, versiBolehDihapus } from "@/lib/domain/versi-admin";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Delete version | Kyrion" };

type Props = PageProps<"/admin/regulasi/[slug]/versi/[versionId]/hapus">;

export default async function HalamanHapusVersi({ params }: Props) {
  await wajibAdmin();
  const { regulation, version } = await bacaVersi(params);
  const daftar = `/admin/regulasi/${regulation.slug}/versi`;
  const data = rincianVersi(regulation.name, version);
  const boleh = versiBolehDihapus(version.status);

  return (
    <Halaman>
      <KepalaHalaman
        judul={`Delete version ${version.versionNumber}${boleh ? "?" : ""}`}
        kembali={{ href: daftar, label: regulation.name, bahasa: "id" }}
      />
      {boleh ? (
        <KartuKonfirmasi
          data={data}
          akibat="Draf ini dihapus permanen beserta catatan perubahannya."
          aksi={hapusVersi.bind(null, regulation.id, version.id)}
          ragam="bahaya"
          ikon="trash-2"
          labelTombol="Delete version"
          labelProses="Deleting…"
          batal={daftar}
        />
      ) : (
        <KartuDitolak data={data} sebab={pesanTolakHapusVersi(version.status)} kembali={daftar} />
      )}
    </Halaman>
  );
}
