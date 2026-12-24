import type { Metadata } from "next";
import { rincianVersi } from "@/app/admin/regulasi/[slug]/versi/rincian-versi";
import { ubahPerubahan } from "@/app/admin/regulasi/[slug]/versi/[versionId]/perubahan/actions";
import { bacaPerubahan } from "@/app/admin/regulasi/[slug]/versi/[versionId]/perubahan/baca-perubahan";
import FormPerubahan from "@/components/FormPerubahan";
import Halaman from "@/components/Halaman";
import KartuDitolak from "@/components/KartuDitolak";
import KepalaHalaman from "@/components/KepalaHalaman";
import { pesanTolakUbahPerubahan } from "@/lib/domain/perubahan";
import { versiBolehDiubah } from "@/lib/domain/versi-admin";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Edit change | Kyrion" };

type Props = PageProps<"/admin/regulasi/[slug]/versi/[versionId]/perubahan/[changeId]/ubah">;

export default async function HalamanUbahPerubahan({ params }: Props) {
  await wajibAdmin();
  const { regulation, version, change } = await bacaPerubahan(params);
  const daftar = `/admin/regulasi/${regulation.slug}/versi/${version.id}/perubahan`;

  return (
    <Halaman>
      <KepalaHalaman judul="Edit change" kembali={{ href: daftar, label: "Changes" }} />
      {versiBolehDiubah(version.status) ? (
        <FormPerubahan
          aksi={ubahPerubahan.bind(null, regulation.id, version.id, change.id)}
          nilaiAwal={{
            description: change.description,
            source: change.source,
            page: change.page === null ? "" : String(change.page),
          }}
          labelTombol="Save changes"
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
