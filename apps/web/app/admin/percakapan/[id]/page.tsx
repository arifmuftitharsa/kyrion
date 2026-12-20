import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import FormBacaPercakapan from "@/components/FormBacaPercakapan";
import { adaPercakapanAdmin } from "@/lib/data/percakapan";
import { wajibAdmin } from "@/lib/sesi";
import { MAKS_ALASAN, skemaIdPercakapan } from "@/lib/skema";
import { focusRing } from "@/lib/styles";

export const metadata: Metadata = { title: "Baca Percakapan | Kyrion" };

// GET sengaja tanpa judul, pemilik, atau isi: semuanya baru terbuka lewat aksi yang diaudit.
export default async function HalamanBacaPercakapan({ params }: { params: Promise<{ id: string }> }) {
  await wajibAdmin();
  const { id } = await params;
  if (!skemaIdPercakapan.safeParse(id).success || !(await adaPercakapanAdmin(id))) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <Link href="/admin/percakapan" className={`rounded text-sm underline ${focusRing}`}>
        ← Kembali ke daftar percakapan
      </Link>
      <h1 className="text-3xl font-bold">Baca Percakapan</h1>
      <FormBacaPercakapan key={id} id={id} maksAlasan={MAKS_ALASAN} />
    </div>
  );
}
