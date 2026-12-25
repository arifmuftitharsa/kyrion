import type { Metadata } from "next";
import { Suspense } from "react";
import BarisRegulasi from "@/components/BarisRegulasi";
import Halaman from "@/components/Halaman";
import KepalaHalaman from "@/components/KepalaHalaman";
import Kosong from "@/components/Kosong";
import PencarianRegulasi from "@/components/PencarianRegulasi";
import { getPublicCategories } from "@/lib/data/categories";
import { getRegulationsByCategory } from "@/lib/data/regulations";
import { namaCocok } from "@/lib/domain/regulasi";
import { todayInJakarta } from "@/lib/domain/tanggal";
import { findEffectiveVersion } from "@/lib/domain/versi";
import { wajibMasuk } from "@/lib/sesi";

export const metadata: Metadata = { title: "Regulations | Kyrion" };

export default async function HalamanDaftar({ searchParams }: PageProps<"/">) {
  // Di luar Suspense, sehingga pengalihan ke /masuk terjadi sebelum halaman mulai dikirim.
  await wajibMasuk();

  return (
    <Halaman>
      <KepalaHalaman judul="Regulations">Aturan kampus dan versi yang berlaku hari ini.</KepalaHalaman>
      {/* Judul dikirim lebih dulu; daftar menyusul setelah basis data menjawab (streaming). */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-ink-2">
            Memuat daftar regulasi…
          </p>
        }
      >
        <DaftarRegulasi searchParams={searchParams} />
      </Suspense>
    </Halaman>
  );
}

async function DaftarRegulasi({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const parameter = await searchParams;
  const daftarKategori = await getPublicCategories();
  // Hanya kategori yang punya regulasi yang dibaca, jadi tanpa kategori berarti belum ada regulasi.
  if (daftarKategori.length === 0) {
    return (
      <Kosong ikon="book-open" judul="Belum ada regulasi">
        Regulasi muncul di sini setelah ditambahkan Admin.
      </Kosong>
    );
  }
  // Nilai yang tidak dikenal (ketikan di alamat, kategori yang sudah ganti nama, parameter ganda) diabaikan.
  const kategori = daftarKategori.find((k) => k.slug === parameter.kategori)?.slug;
  const cari = typeof parameter.cari === "string" ? parameter.cari : "";
  const daftar = (await getRegulationsByCategory(kategori)).filter((r) => namaCocok(r.name, cari));
  // Satu tanggal acuan untuk semua baris dalam satu request.
  const today = todayInJakarta(new Date());

  return (
    <PencarianRegulasi cari={cari} kategori={kategori ?? ""} daftarKategori={daftarKategori} jumlah={daftar.length}>
      {daftar.map((regulasi) => (
        <BarisRegulasi
          key={regulasi.slug}
          regulasi={regulasi}
          berlaku={findEffectiveVersion(regulasi.versions, today)}
        />
      ))}
    </PencarianRegulasi>
  );
}
