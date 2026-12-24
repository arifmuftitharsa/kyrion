import type { Metadata } from "next";
import { simpanKategori } from "@/app/admin/kategori/actions";
import FormKategori from "@/components/FormKategori";
import Halaman from "@/components/Halaman";
import KepalaHalaman from "@/components/KepalaHalaman";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "New category | Kyrion" };

export default async function HalamanTambahKategori() {
  await wajibAdmin();

  return (
    <Halaman>
      <KepalaHalaman judul="New category" kembali={{ href: "/admin/kategori", label: "Categories" }} />
      <FormKategori aksi={simpanKategori} labelTombol="Create category" batal="/admin/kategori" />
    </Halaman>
  );
}
