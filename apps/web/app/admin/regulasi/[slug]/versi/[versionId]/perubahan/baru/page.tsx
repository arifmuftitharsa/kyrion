import type { Metadata } from "next";
import { bacaVersi } from "@/app/admin/regulasi/[slug]/versi/baca-versi";
import { rincianVersi } from "@/app/admin/regulasi/[slug]/versi/rincian-versi";
import { simpanPerubahan } from "@/app/admin/regulasi/[slug]/versi/[versionId]/perubahan/actions";
import FormPerubahan from "@/components/FormPerubahan";
import Halaman from "@/components/Halaman";
import KartuDitolak from "@/components/KartuDitolak";
import KepalaHalaman from "@/components/KepalaHalaman";
import { pesanTolakUbahPerubahan } from "@/lib/domain/perubahan";
import { versiBolehDiubah } from "@/lib/domain/versi-admin";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "New change | Kyrion" };

type Props = PageProps<"/admin/regulasi/[slug]/versi/[versionId]/perubahan/baru">;

export default async function HalamanTambahPerubahan({ params }: Props) {
  await wajibAdmin();
  const { regulation, version } = await bacaVersi(params);
  const daftar = `/admin/regulasi/${regulation.slug}/versi/${version.id}/perubahan`;

  return (
    <Halaman>
      <KepalaHalaman judul="New change" kembali={{ href: daftar, label: "Changes" }} />
      {versiBolehDiubah(version.status) ? (
        <FormPerubahan
          aksi={simpanPerubahan.bind(null, regulation.id, version.id)}
          labelTombol="Add change"
          batal={daftar}
        />
      ) : (
        <KartuDitolak
          data={rincianVersi(regulation.name, version)}
          sebab={pesanTolakUbahPerubahan(version.status)}
          kembali={daftar}
        />
      )}
    </Halaman>
  );
}
