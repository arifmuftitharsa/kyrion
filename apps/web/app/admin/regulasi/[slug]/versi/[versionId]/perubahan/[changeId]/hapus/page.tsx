import type { Metadata } from "next";
import { hapusPerubahan } from "@/app/admin/regulasi/[slug]/versi/[versionId]/perubahan/actions";
import { bacaPerubahan } from "@/app/admin/regulasi/[slug]/versi/[versionId]/perubahan/baca-perubahan";
import Halaman from "@/components/Halaman";
import KartuDitolak from "@/components/KartuDitolak";
import KartuKonfirmasi from "@/components/KartuKonfirmasi";
import KepalaHalaman from "@/components/KepalaHalaman";
import type { BarisRincian } from "@/components/Rincian";
import { pesanTolakHapusPerubahan } from "@/lib/domain/perubahan";
import { versiBolehDiubah } from "@/lib/domain/versi-admin";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Delete change | Kyrion" };

type Props = PageProps<"/admin/regulasi/[slug]/versi/[versionId]/perubahan/[changeId]/hapus">;

export default async function HalamanHapusPerubahan({ params }: Props) {
  await wajibAdmin();
  const { regulation, version, change } = await bacaPerubahan(params);
  const daftar = `/admin/regulasi/${regulation.slug}/versi/${version.id}/perubahan`;
  const boleh = versiBolehDiubah(version.status);
  const data: BarisRincian[] = [
    ["Regulasi", regulation.name],
    ["Versi", version.versionNumber],
    ["Deskripsi", change.description],
  ];

  return (
    <Halaman>
      <KepalaHalaman
        judul={boleh ? "Delete change?" : "Delete change"}
        kembali={{ href: daftar, label: "Changes" }}
      />
      {boleh ? (
        <KartuKonfirmasi
          data={data}
          akibat="Perubahan ini dihapus permanen."
          aksi={hapusPerubahan.bind(null, regulation.id, version.id, change.id)}
          ragam="bahaya"
          ikon="trash-2"
          labelTombol="Delete change"
          labelProses="Deleting…"
          batal={daftar}
        />
      ) : (
        <KartuDitolak data={data} sebab={pesanTolakHapusPerubahan(version.status)} kembali={daftar} />
      )}
    </Halaman>
  );
}
