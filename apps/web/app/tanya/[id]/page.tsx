import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import JawabanAsisten from "@/components/JawabanAsisten";
import Obrolan from "@/components/Obrolan";
import PesanPengguna from "@/components/PesanPengguna";
import { sitasiTersimpan } from "@/lib/asisten/sitasi";
import { cariPercakapanMilik, daftarPesan } from "@/lib/data/percakapan";
import { wajibMasuk } from "@/lib/sesi";
import { skemaIdPercakapan } from "@/lib/skema";

type Props = PageProps<"/tanya/[id]">;

// cache(): judul tab dan isi halaman memakai satu pembacaan yang sama dalam satu request.
const bacaPercakapan = cache(async (userId: string, id: string) => {
  // Satu jawaban 404 untuk bentuk salah, tidak ada, milik orang lain, dan terhapus (F-22).
  const percakapan = skemaIdPercakapan.safeParse(id).success ? await cariPercakapanMilik(userId, id) : null;
  if (!percakapan) notFound();
  return { id, judul: percakapan.title ?? "Tanpa judul" };
});

// Dijalankan terpisah dari halaman, jadi perlu penjaganya sendiri supaya judul percakapan tidak bocor lewat judul tab.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { userId } = await wajibMasuk();
  const { judul } = await bacaPercakapan(userId, (await params).id);
  return { title: `${judul} | Kyrion` };
}

export default async function HalamanPercakapan({ params }: Props) {
  const { userId } = await wajibMasuk();
  const percakapan = await bacaPercakapan(userId, (await params).id);
  const pesan = await daftarPesan(userId, percakapan.id);

  return (
    <Obrolan
      key={percakapan.id}
      tersimpan={percakapan}
      riwayat={pesan.map((p) =>
        p.role === "PENGGUNA" ? (
          <PesanPengguna key={p.id} isi={p.content} />
        ) : (
          <JawabanAsisten
            key={p.id}
            status={p.responseType}
            jawaban={p.content}
            sitasi={sitasiTersimpan(p.citations)}
          />
        ),
      )}
    />
  );
}
