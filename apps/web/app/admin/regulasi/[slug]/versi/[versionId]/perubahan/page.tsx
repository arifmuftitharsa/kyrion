import type { Metadata } from "next";
import { bacaVersi } from "@/app/admin/regulasi/[slug]/versi/baca-versi";
import Halaman from "@/components/Halaman";
import Ikon from "@/components/Ikon";
import KepalaHalaman from "@/components/KepalaHalaman";
import Kosong from "@/components/Kosong";
import MenuOpsi from "@/components/MenuOpsi";
import StatusBadge from "@/components/StatusBadge";
import Tautan from "@/components/Tautan";
import TautanTombol from "@/components/TautanTombol";
import { getAdminChanges } from "@/lib/data/changes";
import { getAdminVersions } from "@/lib/data/versions";
import { todayInJakarta } from "@/lib/domain/tanggal";
import { findEffectiveVersion } from "@/lib/domain/versi";
import { versiBolehDiubah } from "@/lib/domain/versi-admin";
import { wajibAdmin } from "@/lib/sesi";
import { SUMBER_PERUBAHAN_LABEL } from "@/lib/types";

export const metadata: Metadata = { title: "Changes | Kyrion" };

type Props = PageProps<"/admin/regulasi/[slug]/versi/[versionId]/perubahan">;

export default async function HalamanPerubahan({ params }: Props) {
  await wajibAdmin();
  const { regulation, version } = await bacaVersi(params);
  const [changes, semuaVersi] = await Promise.all([getAdminChanges(version.id), getAdminVersions(regulation.id)]);
  const berlaku = findEffectiveVersion(semuaVersi, todayInJakarta(new Date()));
  // Yang tampil adalah status turunan; boleh tidaknya diubah tetap dari status tersimpan.
  const status = semuaVersi.find((v) => v.id === version.id)?.status ?? version.status;
  const boleh = versiBolehDiubah(version.status);

  const daftarVersi = `/admin/regulasi/${regulation.slug}/versi`;
  const dasar = `${daftarVersi}/${version.id}/perubahan`;
  const tombolBaru = boleh && (
    <TautanTombol href={`${dasar}/baru`} ragam="utama">
      <Ikon nama="plus" />
      New change
    </TautanTombol>
  );

  return (
    <Halaman>
      <KepalaHalaman
        judul="Changes"
        kembali={{ href: daftarVersi, label: regulation.name, bahasa: "id" }}
        aksi={changes.length > 0 && tombolBaru}
      >
        <p className="flex flex-wrap items-center gap-2">
          Versi {version.versionNumber}
          <StatusBadge status={status} berlaku={version.id === berlaku?.id} />
        </p>
        <p>
          {boleh
            ? "Butir perubahan dicatat manual dan hanya dapat diubah selama versi berstatus Draf."
            : "Isi versi ini terkunci: perubahan tidak dapat ditambah, diubah, atau dihapus."}
        </p>
      </KepalaHalaman>

      {changes.length === 0 ? (
        <Kosong ikon="git-compare-arrows" judul="Belum ada perubahan tercatat" aksi={tombolBaru}>
          {boleh ? "Catat apa yang berbeda dari versi sebelumnya." : "Versi ini terkunci tanpa catatan perubahan."}
        </Kosong>
      ) : (
        <ul className="border-t border-line">
          {changes.map(({ id, description, source, page }, i) => (
            <li key={id} className="flex items-start gap-4 border-b border-line py-3.5">
              <div className="min-w-0 flex-1 wrap-anywhere">
                <p>{description}</p>
                <p className="text-sm text-ink-2">
                  {SUMBER_PERUBAHAN_LABEL[source]}
                  {page !== null && `, hlm. ${page}`}
                </p>
              </div>
              {boleh && (
                // Titik tiganya sejajar baris pertama teks.
                <div className="-my-[calc((var(--spacing-kontrol)-1.5rem)/2)] -mr-2.5 @tabel/isi:mr-0">
                  <MenuOpsi milik={`change ${i + 1}`}>
                    <Tautan href={`${dasar}/${id}/ubah`}>
                      <Ikon nama="pencil" />
                      Edit
                    </Tautan>
                    <Tautan href={`${dasar}/${id}/hapus`} data-bahaya>
                      <Ikon nama="trash-2" />
                      Delete
                    </Tautan>
                  </MenuOpsi>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Halaman>
  );
}
