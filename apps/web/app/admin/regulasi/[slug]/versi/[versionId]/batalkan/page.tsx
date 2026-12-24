import type { Metadata } from "next";
import { batalkanVersi } from "@/app/admin/regulasi/[slug]/versi/actions";
import { bacaVersi } from "@/app/admin/regulasi/[slug]/versi/baca-versi";
import { rincianVersi } from "@/app/admin/regulasi/[slug]/versi/rincian-versi";
import Halaman from "@/components/Halaman";
import KartuDitolak from "@/components/KartuDitolak";
import KartuKonfirmasi from "@/components/KartuKonfirmasi";
import KepalaHalaman from "@/components/KepalaHalaman";
import { pesanTolakBatalkanVersi, versiBolehDibatalkan } from "@/lib/domain/versi-admin";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Batalkan versi | Kyrion" };

type Props = PageProps<"/admin/regulasi/[slug]/versi/[versionId]/batalkan">;

export default async function HalamanBatalkanVersi({ params }: Props) {
  await wajibAdmin();
  const { regulation, version } = await bacaVersi(params);
  const daftar = `/admin/regulasi/${regulation.slug}/versi`;
  const data = rincianVersi(regulation.name, version);
  const boleh = versiBolehDibatalkan(version.status);

  return (
    <Halaman>
      <KepalaHalaman
        judul={`Batalkan versi ${version.versionNumber}${boleh ? "?" : ""}`}
        bahasa="id"
        kembali={{ href: daftar, label: regulation.name, bahasa: "id" }}
      />
      {boleh ? (
        <KartuKonfirmasi
          data={data}
          akibat={
            "Versi tetap tersimpan sebagai jejak dengan status Dibatalkan, berkasnya tidak dihapus, dan pembatalan " +
            "tidak dapat diurungkan."
          }
          aksi={batalkanVersi.bind(null, regulation.id, version.id)}
          ragam="bahaya"
          ikon="ban"
          labelTombol="Batalkan versi"
          labelProses="Membatalkan…"
          lang="id"
          batal={daftar}
          labelBatal="Keep draft"
        />
      ) : (
        <KartuDitolak data={data} sebab={pesanTolakBatalkanVersi(version.status)} kembali={daftar} />
      )}
    </Halaman>
  );
}
