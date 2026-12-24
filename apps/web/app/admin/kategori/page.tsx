import type { Metadata } from "next";
import Halaman from "@/components/Halaman";
import Ikon from "@/components/Ikon";
import KepalaHalaman from "@/components/KepalaHalaman";
import Kosong from "@/components/Kosong";
import MenuOpsi from "@/components/MenuOpsi";
import Tabel, { Baris, Sel, SelAksi, SelNama } from "@/components/Tabel";
import Tautan from "@/components/Tautan";
import TautanTombol from "@/components/TautanTombol";
import { getAdminCategories } from "@/lib/data/categories";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Categories | Kyrion" };

export default async function HalamanKelolaKategori() {
  await wajibAdmin();
  const categories = await getAdminCategories();
  const tombolBaru = (
    <TautanTombol href="/admin/kategori/baru" ragam="utama">
      <Ikon nama="plus" />
      New category
    </TautanTombol>
  );

  return (
    <Halaman>
      <KepalaHalaman judul="Categories" aksi={categories.length > 0 && tombolBaru}>
        Hanya kategori tanpa regulasi yang dapat dihapus.
      </KepalaHalaman>

      {categories.length === 0 ? (
        <Kosong ikon="tags" judul="Belum ada kategori" aksi={tombolBaru}>
          Buat kategori pertama untuk mengelompokkan regulasi.
        </Kosong>
      ) : (
        <Tabel
          keterangan="Semua kategori dan jumlah regulasinya"
          kolom={["Nama", "Jumlah regulasi"]}
          lebar="minmax(0,1.75fr) minmax(0,1fr) var(--spacing-kontrol)"
        >
          {categories.map(({ id, slug, name, regulationCount }) => (
            <Baris key={id}>
              <SelNama>{name}</SelNama>
              <Sel className="tabular-nums">
                {regulationCount}
                <span className="@tabel/isi:hidden"> regulasi</span>
              </Sel>
              <SelAksi>
                <MenuOpsi milik={name}>
                  <Tautan href={`/admin/kategori/${slug}/ubah`}>
                    <Ikon nama="pencil" />
                    Rename
                  </Tautan>
                  <hr />
                  <Tautan href={`/admin/kategori/${slug}/hapus`} data-bahaya>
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
