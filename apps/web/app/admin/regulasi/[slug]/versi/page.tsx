import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Halaman from "@/components/Halaman";
import Ikon from "@/components/Ikon";
import KepalaHalaman from "@/components/KepalaHalaman";
import Kosong from "@/components/Kosong";
import MenuOpsi from "@/components/MenuOpsi";
import StatusBadge from "@/components/StatusBadge";
import StatusIndeks from "@/components/StatusIndeks";
import Tabel, { Baris, Sel, SelAksi, SelNama } from "@/components/Tabel";
import Tanggal from "@/components/Tanggal";
import Tautan from "@/components/Tautan";
import TautanTombol from "@/components/TautanTombol";
import { getAdminRegulationBySlug } from "@/lib/data/regulations";
import { getAdminVersions, type AdminVersion } from "@/lib/data/versions";
import { todayInJakarta } from "@/lib/domain/tanggal";
import { findEffectiveVersion } from "@/lib/domain/versi";
import { formatUkuranBerkas } from "@/lib/format";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Manage versions | Kyrion" };

export default async function HalamanKelolaVersi({ params }: PageProps<"/admin/regulasi/[slug]/versi">) {
  await wajibAdmin();
  const regulation = await getAdminRegulationBySlug((await params).slug);
  if (!regulation) notFound();
  // Semua status ditampilkan untuk admin, berbeda dengan halaman publik.
  const versions = await getAdminVersions(regulation.id);
  const berlaku = findEffectiveVersion(versions, todayInJakarta(new Date()));
  const dasar = `/admin/regulasi/${regulation.slug}/versi`;
  const tombolBaru = (
    <TautanTombol href={`${dasar}/baru`} ragam="utama">
      <Ikon nama="plus" />
      New version
    </TautanTombol>
  );

  return (
    <Halaman>
      <KepalaHalaman
        judul={regulation.name}
        bahasa="id"
        kembali={{ href: "/admin/regulasi", label: "Manage regulations" }}
        aksi={versions.length > 0 && tombolBaru}
      >
        Hanya versi Draf yang dapat diubah, dihapus, disahkan, atau dibatalkan. Pengesahan tidak dapat dibatalkan.
      </KepalaHalaman>

      {versions.length === 0 ? (
        <Kosong ikon="layers" judul="Belum ada versi" aksi={tombolBaru}>
          Buat Draf pertama, unggah PDF, lalu sahkan.
        </Kosong>
      ) : (
        <Tabel
          keterangan={`Semua versi ${regulation.name}`}
          kolom={["Versi", "Status", "Mulai berlaku", "Perubahan", "Berkas"]}
          lebar="minmax(0,1.15fr) minmax(8rem,1fr) 8.5rem 4.75rem 5.5rem calc(5.75rem + var(--spacing-kontrol))"
        >
          {versions.map((version) => (
            <BarisVersi key={version.id} version={version} berlaku={version === berlaku} dasar={dasar} />
          ))}
        </Tabel>
      )}
    </Halaman>
  );
}

// Di baris yang bertumpuk cukup dibacakan, supaya jumlah selnya tetap sama dengan jumlah judul kolom.
const HANYA_DI_KOLOM = "sr-only @tabel/isi:not-sr-only";

interface BarisVersiProps {
  version: AdminVersion;
  berlaku: boolean;
  /** Alamat halaman ini. */
  dasar: string;
}

function BarisVersi({ version, berlaku, dasar }: BarisVersiProps) {
  const { versionNumber, status, effectiveDate, changeSummary, changeCount, fileSize, indexJob } = version;
  const alamat = `${dasar}/${version.id}`;
  // Hanya tampilan: server tetap menolak mengubah versi yang bukan Draf.
  const draf = status === "DRAF";

  return (
    <Baris bertombol={draf}>
      <SelNama sebaris>
        {versionNumber}
        {changeSummary && (
          <span className="hidden truncate font-normal text-ink-2 @tabel/isi:block">{changeSummary}</span>
        )}
      </SelNama>
      <Sel>
        <StatusBadge status={status} berlaku={berlaku} />
        {indexJob && (
          <span className="mt-0.5 hidden @tabel/isi:block">
            <StatusIndeks indeks={indexJob} />
          </span>
        )}
      </Sel>
      <Sel className="flex basis-full flex-wrap gap-x-3.5 @tabel/isi:block">
        <span>
          <span className="@tabel/isi:hidden">Mulai </span>
          <Tanggal iso={effectiveDate} />
        </span>
        <span className="empty:hidden @tabel/isi:hidden">
          <StatusIndeks indeks={indexJob} />
        </span>
      </Sel>
      <Sel className={`tabular-nums ${changeCount === 0 ? HANYA_DI_KOLOM : ""}`}>
        {changeCount}
        <span className="@tabel/isi:hidden"> perubahan</span>
      </Sel>
      {fileSize === null ? (
        <Sel className={HANYA_DI_KOLOM}>Belum ada</Sel>
      ) : (
        <Sel className="flex">
          {/* <a> biasa: Link akan mengambil berkasnya lebih dulu. */}
          <a
            href={`${alamat}/berkas`}
            aria-label={`Download PDF, ${versionNumber}, ${formatUkuranBerkas(fileSize)}`}
            lang="en"
            className={
              "-my-2 -ml-2 inline-flex min-h-kontrol items-center gap-1.5 rounded-lg px-2 font-medium text-ink-2 " +
              "whitespace-nowrap hover:bg-fill hover:text-ink"
            }
          >
            <Ikon nama="download" ukuran={16} />
            {formatUkuranBerkas(fileSize)}
          </a>
        </Sel>
      )}
      <SelAksi>
        {draf &&
          (fileSize === null ? (
            <TautanTombol href={`${alamat}/ubah`} aria-label={`Add file, ${versionNumber}`}>
              Add file
            </TautanTombol>
          ) : (
            <TautanTombol href={`${alamat}/sahkan`} aria-label={`Sahkan versi ${versionNumber}`} lang="id">
              Sahkan
            </TautanTombol>
          ))}
        <MenuOpsi milik={versionNumber}>
          {draf && (
            <Tautan href={`${alamat}/ubah`}>
              <Ikon nama="pencil" />
              Edit
            </Tautan>
          )}
          <Tautan href={`${alamat}/perubahan`}>
            <Ikon nama="git-compare-arrows" />
            Changes
          </Tautan>
          {draf && (
            <>
              <hr />
              <Tautan href={`${alamat}/batalkan`} lang="id">
                <Ikon nama="ban" />
                Batalkan versi
              </Tautan>
              <Tautan href={`${alamat}/hapus`} data-bahaya>
                <Ikon nama="trash-2" />
                Delete
              </Tautan>
            </>
          )}
        </MenuOpsi>
      </SelAksi>
    </Baris>
  );
}
