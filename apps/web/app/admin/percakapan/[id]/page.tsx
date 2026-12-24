import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FormBacaPercakapan from "@/components/FormBacaPercakapan";
import Halaman from "@/components/Halaman";
import { adaPercakapanAdmin } from "@/lib/data/percakapan";
import { wajibAdmin } from "@/lib/sesi";
import { MAKS_ALASAN, skemaIdPercakapan } from "@/lib/skema";

export const metadata: Metadata = { title: "Open chat | Kyrion" };

// GET sengaja tanpa judul, pemilik, atau isi: semuanya baru terbuka lewat aksi yang diaudit.
export default async function HalamanBacaPercakapan({ params }: { params: Promise<{ id: string }> }) {
  await wajibAdmin();
  const { id } = await params;
  if (!skemaIdPercakapan.safeParse(id).success || !(await adaPercakapanAdmin(id))) notFound();

  return (
    <Halaman>
      <FormBacaPercakapan key={id} id={id} maksAlasan={MAKS_ALASAN} />
    </Halaman>
  );
}
