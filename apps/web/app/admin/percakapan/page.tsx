import type { Metadata } from "next";
import Link from "next/link";
import { hapusPercakapanAdmin } from "@/app/admin/percakapan/actions";
import FormKonfirmasi from "@/components/FormKonfirmasi";
import { daftarPercakapanAdmin } from "@/lib/data/percakapan";
import { wajibAdmin } from "@/lib/sesi";
import { focusRing } from "@/lib/styles";

export const metadata: Metadata = { title: "Percakapan Pengguna | Kyrion" };

const waktu = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

export default async function HalamanPercakapanAdmin() {
  await wajibAdmin();
  const daftar = await daftarPercakapanAdmin();

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <h1 className="text-3xl font-bold">Percakapan Pengguna</h1>
      <p className="text-sm text-slate-700">
        Membuka isi percakapan memerlukan alasan, dan keduanya dicatat di log audit. Menghapus hanya
        menyembunyikan percakapan dari semua Admin; pemiliknya tetap melihatnya.
      </p>
      {daftar.length === 0 ? (
        <p>Tidak ada percakapan.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">Daftar percakapan semua pengguna</caption>
            <thead>
              <tr className="border-b border-slate-300">
                <th scope="col" className="py-2 pr-4">Judul</th>
                <th scope="col" className="py-2 pr-4">Pemilik</th>
                <th scope="col" className="py-2 pr-4">Terakhir</th>
                <th scope="col" className="py-2">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {daftar.map((p) => {
                const judul = p.title ?? "Tanpa judul";
                return (
                  <tr key={p.id} className="border-b border-slate-200 align-top">
                    <td className="py-2 pr-4 break-words">
                      <Link href={`/admin/percakapan/${p.id}`} className={`rounded text-blue-800 underline underline-offset-4 ${focusRing}`}>
                        {judul}
                      </Link>
                      {p.deletedByOwnerAt && <span className="block text-sm text-amber-800">dihapus pengguna</span>}
                    </td>
                    <td className="py-2 pr-4 break-all">{p.owner.email}</td>
                    <td className="py-2 pr-4">{waktu.format(p.updatedAt)}</td>
                    <td className="py-2">
                      <details>
                        <summary className={`w-fit cursor-pointer rounded text-red-800 ${focusRing}`}>
                          Hapus<span className="sr-only"> percakapan {judul}</span>
                        </summary>
                        <FormKonfirmasi
                          aksi={hapusPercakapanAdmin.bind(null, p.id)}
                          labelTombol={`Ya, hapus "${judul}"`}
                          labelProses="Menghapus..."
                          ragam="bahaya"
                          lang="id"
                        />
                      </details>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
