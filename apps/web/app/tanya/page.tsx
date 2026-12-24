import type { Metadata } from "next";
import Link from "next/link";
import { hapusPercakapanSaya } from "@/app/tanya/actions";
import FormKonfirmasi from "@/components/FormKonfirmasi";
import FormTanya from "@/components/FormTanya";
import Halaman from "@/components/Halaman";
import { PEMBERITAHUAN_PERCAKAPAN } from "@/lib/asisten/pemberitahuan";
import { daftarPercakapanMilik } from "@/lib/data/percakapan";
import { wajibMasuk } from "@/lib/sesi";
import { focusRing } from "@/lib/styles";

export const metadata: Metadata = { title: "Tanya | Kyrion" };

const waktu = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

export default async function HalamanTanya() {
  const { userId } = await wajibMasuk();
  const daftar = await daftarPercakapanMilik(userId);

  return (
    <Halaman>
      <h1 className="text-3xl font-bold">Tanya Regulasi</h1>
      <FormTanya />

      <section aria-labelledby="percakapan-saya" className="space-y-2">
        <h2 id="percakapan-saya" className="text-xl font-bold">Percakapan saya</h2>
        {daftar.length === 0 ? (
          <p>Belum ada percakapan.</p>
        ) : (
          <ul className="divide-y divide-slate-200 border-y border-slate-200">
            {daftar.map((p) => {
              const judul = p.title ?? "Tanpa judul";
              return (
                <li key={p.id} className="space-y-1 py-3 break-words">
                  <Link href={`/tanya/${p.id}`} className={`rounded text-blue-800 underline underline-offset-4 ${focusRing}`}>
                    {judul}
                  </Link>
                  <p className="text-sm text-slate-700">Terakhir {waktu.format(p.updatedAt)}</p>
                  {/* details bawaan peramban: langkah konfirmasi tanpa JavaScript tambahan. */}
                  <details>
                    <summary className={`w-fit cursor-pointer rounded text-red-800 ${focusRing}`}>
                      Hapus<span className="sr-only"> percakapan {judul}</span>
                    </summary>
                    <p className="mt-2 text-sm text-slate-700">{PEMBERITAHUAN_PERCAKAPAN}</p>
                    <FormKonfirmasi
                      aksi={hapusPercakapanSaya.bind(null, p.id)}
                      labelTombol={`Ya, hapus "${judul}"`}
                      labelProses="Menghapus..."
                      ragam="bahaya"
                      lang="id"
                    />
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Halaman>
  );
}
