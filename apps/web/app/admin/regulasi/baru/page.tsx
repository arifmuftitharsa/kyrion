import type { Metadata } from "next";
import { simpanRegulasi } from "@/app/admin/regulasi/actions";
import FormRegulasi from "@/components/FormRegulasi";
import Halaman from "@/components/Halaman";
import Ikon from "@/components/Ikon";
import KepalaHalaman from "@/components/KepalaHalaman";
import Kosong from "@/components/Kosong";
import TautanTombol from "@/components/TautanTombol";
import { getCategoryOptions } from "@/lib/data/categories";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "New regulation | Kyrion" };

export default async function HalamanTambahRegulasi() {
  await wajibAdmin();
  const kategori = await getCategoryOptions();

  return (
    <Halaman>
      <KepalaHalaman judul="New regulation" kembali={{ href: "/admin/regulasi", label: "Manage regulations" }} />
      {kategori.length === 0 ? (
        <Kosong
          ikon="tags"
          judul="Belum ada kategori"
          aksi={
            <TautanTombol href="/admin/kategori/baru" ragam="utama">
              <Ikon nama="plus" />
              New category
            </TautanTombol>
          }
        >
          Setiap regulasi butuh kategori. Buat kategorinya dulu.
        </Kosong>
      ) : (
        <FormRegulasi
          aksi={simpanRegulasi}
          kategori={kategori}
          labelTombol="Create regulation"
          batal="/admin/regulasi"
        />
      )}
    </Halaman>
  );
}
