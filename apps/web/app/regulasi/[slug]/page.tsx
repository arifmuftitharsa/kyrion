import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BandingVersi from "@/components/BandingVersi";
import Halaman from "@/components/Halaman";
import Ikon from "@/components/Ikon";
import KepalaHalaman from "@/components/KepalaHalaman";
import Kosong from "@/components/Kosong";
import TautanTombol from "@/components/TautanTombol";
import VersiBerlaku from "@/components/VersiBerlaku";
import VersionTimeline from "@/components/VersionTimeline";
import { putuskanAkses } from "@/lib/akses/keputusan";
import { getRegulationBySlug } from "@/lib/data/regulations";
import { todayInJakarta } from "@/lib/domain/tanggal";
import { hitungMasaBerlaku } from "@/lib/domain/versi";
import { wajibMasuk } from "@/lib/sesi";

// Bentuk slug yang sah: huruf kecil/angka, dipisah satu strip.
const FORMAT_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type Props = PageProps<"/regulasi/[slug]">;

// cache(): judul tab dan isi halaman memakai satu pembacaan yang sama dalam satu request.
const bacaRegulasi = cache(async (slug: string) => {
  // Bentuknya dicek dulu: murah, dan tidak perlu menyentuh basis data.
  const regulasi = FORMAT_SLUG.test(slug) ? await getRegulationBySlug(slug) : undefined;
  if (!regulasi) notFound();
  return regulasi;
});

// Dijalankan terpisah dari halaman, jadi perlu penjaganya sendiri supaya nama regulasi tidak bocor lewat judul tab.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await wajibMasuk();
  const regulasi = await bacaRegulasi((await params).slug);
  return { title: `${regulasi.name} | Kyrion` };
}

export default async function HalamanRegulasi({ params, searchParams }: Props) {
  const sesi = await wajibMasuk();
  const admin = putuskanAkses(sesi, "admin") === "izinkan";
  const regulasi = await bacaRegulasi((await params).slug);
  const { dari, ke } = await searchParams;

  // Satu tanggal acuan untuk semua bagian dalam satu request.
  const today = todayInJakarta(new Date());
  const masa = hitungMasaBerlaku(regulasi.versions, today);
  const kelolaVersi = `/admin/regulasi/${regulasi.slug}/versi`;
  const tautanBerkas = admin ? (id: string) => `${kelolaVersi}/${id}/berkas` : undefined;

  return (
    <Halaman>
      <KepalaHalaman
        judul={regulasi.name}
        bahasa="id"
        kembali={{ href: "/", label: "Regulations" }}
        aksi={
          admin && (
            <TautanTombol href={kelolaVersi}>
              <Ikon nama="settings-2" />
              Manage versions
            </TautanTombol>
          )
        }
      >
        {regulasi.description && <p>{regulasi.description}</p>}
        <p className="text-sm">Kategori: {regulasi.category}</p>
      </KepalaHalaman>

      {masa.length > 0 ? (
        <>
          <VersiBerlaku masa={masa} today={today} tautanBerkas={tautanBerkas} />
          <section aria-labelledby="riwayat-versi">
            <h2 id="riwayat-versi" className="pb-2.5 text-lg/snug font-semibold tracking-tight">
              Riwayat versi
            </h2>
            <VersionTimeline masa={masa} tautanBerkas={tautanBerkas} />
            {!admin && (
              <p className="pt-3.5 text-sm text-ink-2">
                Menemukan PDF yang mencurigakan? Tanyakan ke Admin Akademik.
              </p>
            )}
          </section>
        </>
      ) : (
        <Kosong ikon="circle-dashed" judul="Belum ada versi">
          Regulasi ini sudah terdaftar, tetapi belum ada versi yang disahkan.
        </Kosong>
      )}

      {/* Hanya Admin; butuh minimal dua versi yang pernah disahkan. */}
      {admin && regulasi.versions.length >= 2 && (
        <BandingVersi slug={regulasi.slug} versions={regulasi.versions} dari={dari} ke={ke} />
      )}
    </Halaman>
  );
}
