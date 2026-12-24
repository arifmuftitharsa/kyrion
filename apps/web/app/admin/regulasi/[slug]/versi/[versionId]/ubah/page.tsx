import type { Metadata } from "next";
import { ubahVersi } from "@/app/admin/regulasi/[slug]/versi/actions";
import { bacaVersi } from "@/app/admin/regulasi/[slug]/versi/baca-versi";
import { rincianVersi } from "@/app/admin/regulasi/[slug]/versi/rincian-versi";
import FormVersi from "@/components/FormVersi";
import Halaman from "@/components/Halaman";
import KartuDitolak from "@/components/KartuDitolak";
import KepalaHalaman from "@/components/KepalaHalaman";
import { pecahTanggalIso } from "@/lib/domain/tanggal";
import { pesanTolakUbahVersi, versiBolehDiubah } from "@/lib/domain/versi-admin";
import { formatUkuranBerkas } from "@/lib/format";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Edit version | Kyrion" };

type Props = PageProps<"/admin/regulasi/[slug]/versi/[versionId]/ubah">;

export default async function HalamanUbahVersi({ params }: Props) {
  await wajibAdmin();
  const { regulation, version } = await bacaVersi(params);
  const daftar = `/admin/regulasi/${regulation.slug}/versi`;
  const { hari, bulan, tahun } = pecahTanggalIso(version.effectiveDate);

  return (
    <Halaman>
      <KepalaHalaman judul="Edit version" kembali={{ href: daftar, label: regulation.name, bahasa: "id" }} />
      {versiBolehDiubah(version.status) ? (
        <FormVersi
          aksi={ubahVersi.bind(null, regulation.id, version.id)}
          nilaiAwal={{
            versionNumber: version.versionNumber,
            effectiveDay: String(hari),
            effectiveMonth: String(bulan),
            effectiveYear: String(tahun),
            changeSummary: version.changeSummary ?? "",
          }}
          berkasSaatIni={
            version.fileName && version.fileSize !== null
              ? { nama: version.fileName, ukuran: formatUkuranBerkas(version.fileSize) }
              : undefined
          }
          labelTombol="Save changes"
          batal={daftar}
        />
      ) : (
        <KartuDitolak
          data={rincianVersi(regulation.name, version)}
          sebab={pesanTolakUbahVersi(version.status)}
          kembali={daftar}
        />
      )}
    </Halaman>
  );
}
