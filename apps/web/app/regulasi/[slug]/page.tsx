import Link from "next/link";
import { notFound } from "next/navigation";
import BandingVersi from "@/components/BandingVersi";
import CurrentVersionInfo from "@/components/CurrentVersionInfo";
import Halaman from "@/components/Halaman";
import VersionTimeline from "@/components/VersionTimeline";
import { getRegulationBySlug } from "@/lib/data/regulations";
import { putuskanAkses } from "@/lib/akses/keputusan";
import { todayInJakarta } from "@/lib/domain/tanggal";
import { findEffectiveVersion } from "@/lib/domain/versi";
import { wajibMasuk } from "@/lib/sesi";
import { focusRing } from "@/lib/styles";

// Bentuk slug yang sah: huruf kecil/angka, dipisah satu strip.
const FORMAT_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface RegulationDetailPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ dari?: string | string[]; ke?: string | string[] }>;
}

export default async function RegulationDetailPage({
  params,
  searchParams,
}: RegulationDetailPageProps) {
  const sesi = await wajibMasuk();
  const admin = putuskanAkses(sesi, "admin") === "izinkan";
  // Di Next.js 16 params berupa Promise, jadi wajib di-await.
  const { slug } = await params;
  // searchParams juga Promise; dibaca untuk perbandingan versi (F-04).
  const { dari, ke } = await searchParams;

  // Cek bentuk dulu: murah, dan tidak perlu menyentuh data.
  if (!FORMAT_SLUG.test(slug)) notFound();

  const regulation = await getRegulationBySlug(slug);

  // Slug yang bentuknya wajar tetapi tidak ada di data juga 404.
  if (!regulation) notFound();

  // Satu tanggal acuan untuk ringkasan dan timeline dalam satu request.
  const today = todayInJakarta(new Date());

  return (
    <Halaman>
      <Link
        href="/"
        className={`inline-block rounded font-medium text-blue-800 underline underline-offset-4 hover:text-blue-900 ${focusRing}`}
      >
        <span aria-hidden="true">← </span>Kembali ke Daftar Regulasi
      </Link>

      <header className="space-y-2">
        <p className="text-sm font-medium text-slate-600">{regulation.category}</p>
        <h1 className="text-3xl font-bold text-slate-900">{regulation.name}</h1>
        {regulation.description && (
          <p className="max-w-3xl text-slate-700">{regulation.description}</p>
        )}
        {/* Tanpa versi, keadaan kosong cukup ditampilkan VersionTimeline. */}
        {regulation.versions.length > 0 && (
          <CurrentVersionInfo
            hasVersions
            currentVersion={findEffectiveVersion(regulation.versions, today)}
          />
        )}
      </header>

      {/* aria-labelledby menamai section dari judulnya sehingga muncul sebagai landmark. */}
      <section
        aria-labelledby="riwayat-versi"
        className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 id="riwayat-versi" className="mb-4 text-xl font-semibold text-slate-900">
          Riwayat Versi
        </h2>
        <VersionTimeline
          versions={regulation.versions}
          tautanBerkas={
            admin
              ? (id) => `/admin/regulasi/${regulation.slug}/versi/${id}/berkas`
              : undefined
          }
          today={today}
        />
      </section>

      {/* Hanya Admin; butuh minimal dua versi yang pernah disahkan. */}
      {admin && regulation.versions.length >= 2 && (
        <BandingVersi slug={regulation.slug} versions={regulation.versions} dari={dari} ke={ke} />
      )}
    </Halaman>
  );
}