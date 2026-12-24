import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import FormTanya from "@/components/FormTanya";
import Halaman from "@/components/Halaman";
import JawabanAsisten from "@/components/JawabanAsisten";
import PesanPengguna from "@/components/PesanPengguna";
import { sitasiTersimpan } from "@/lib/asisten/sitasi";
import { cariPercakapanMilik, daftarPesan } from "@/lib/data/percakapan";
import { wajibMasuk } from "@/lib/sesi";

export const metadata: Metadata = { title: "Percakapan | Kyrion" };

export default async function HalamanPercakapan({ params }: { params: Promise<{ id: string }> }) {
  const { userId } = await wajibMasuk();
  const { id } = await params;

  // Satu jawaban 404 untuk bentuk salah, tidak ada, milik orang lain, dan terhapus (F-22).
  if (!z.uuid().safeParse(id).success || !(await cariPercakapanMilik(userId, id))) notFound();
  const pesan = await daftarPesan(userId, id);

  return (
    <Halaman>
      <h1 className="text-3xl font-bold">Percakapan</h1>
      <FormTanya
        key={id}
        percakapanId={id}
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
    </Halaman>
  );
}
