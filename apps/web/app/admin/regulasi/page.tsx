import type { Metadata } from "next";
import Halaman from "@/components/Halaman";
import Ikon from "@/components/Ikon";
import KepalaHalaman from "@/components/KepalaHalaman";
import Kosong from "@/components/Kosong";
import MenuOpsi from "@/components/MenuOpsi";
import Tabel, { Baris, Sel, SelAksi, SelNama } from "@/components/Tabel";
import Tautan from "@/components/Tautan";
import TautanBaris from "@/components/TautanBaris";
import TautanTombol from "@/components/TautanTombol";
import { getAdminRegulations } from "@/lib/data/regulations";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Manage regulations | Kyrion" };

export default async function HalamanKelolaRegulasi() {
  await wajibAdmin();
  const regulations = await getAdminRegulations();
  const tombolBaru = (
    <TautanTombol href="/admin/regulasi/baru" ragam="utama">
      <Ikon nama="plus" />
      New regulation
    </TautanTombol>
  );

  return (
    <Halaman>
      <KepalaHalaman judul="Manage regulations" aksi={regulations.length > 0 && tombolBaru}>
        Tambah regulasi, lalu kelola versi dan pengesahannya.
      </KepalaHalaman>

      {regulations.length === 0 ? (
        <Kosong ikon="files" judul="Belum ada regulasi" aksi={tombolBaru}>
          Tambahkan regulasi pertama, lalu buat versinya.
        </Kosong>
      ) : (
        <Tabel
          keterangan="Semua regulasi dan jumlah versinya"
          kolom={["Nama", "Kategori", "Jumlah versi"]}
          lebar="minmax(0,1fr) 13rem 6.5rem var(--spacing-kontrol)"
        >
          {regulations.map(({ id, slug, name, category, versionCount }) => (
            <Baris key={id}>
              <SelNama>
                <TautanBaris href={`/admin/regulasi/${slug}/versi`}>{name}</TautanBaris>
              </SelNama>
              <Sel>{category}</Sel>
              <Sel className="tabular-nums">
                {versionCount}
                <span className="@tabel/isi:hidden"> versi</span>
              </Sel>
              <SelAksi>
                <MenuOpsi milik={name}>
                  <Tautan href={`/admin/regulasi/${slug}/versi`}>
                    <Ikon nama="layers" />
                    Versions
                  </Tautan>
                  <Tautan href={`/regulasi/${slug}`}>
                    <Ikon nama="eye" />
                    View as reader
                  </Tautan>
                  <Tautan href={`/admin/regulasi/${slug}/ubah`}>
                    <Ikon nama="pencil" />
                    Edit
                  </Tautan>
                  <hr />
                  <Tautan href={`/admin/regulasi/${slug}/hapus`} data-bahaya>
                    <Ikon nama="trash-2" />
                    Delete
                  </Tautan>
                </MenuOpsi>
              </SelAksi>
            </Baris>
          ))}
        </Tabel>
      )}
    </Halaman>
  );
}
