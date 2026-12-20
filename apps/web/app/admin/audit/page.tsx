import type { Metadata } from "next";
import { daftarAudit } from "@/lib/data/audit";
import { getPrisma } from "@/lib/prisma";
import { wajibAdmin } from "@/lib/sesi";
import { focusRing } from "@/lib/styles";

export const metadata: Metadata = { title: "Log Audit | Kyrion" };

const PANJANG_RINGKAS = 80;

/** "2026-12-20 03:00:00 UTC". */
const waktuUtc = (waktu: Date) => `${waktu.toISOString().slice(0, 19).replace("T", " ")} UTC`;

// Teks bebas (bisa berisi alasan dari Admin): selalu teks biasa. Dipotong per code point.
function Keterangan({ isi }: { isi: string | null }) {
  if (!isi) return "-";
  const huruf = Array.from(isi);
  if (huruf.length <= PANJANG_RINGKAS) return isi;
  return (
    <details>
      <summary className={`cursor-pointer rounded ${focusRing}`}>{huruf.slice(0, PANJANG_RINGKAS).join("")}…</summary>
      <p className="mt-1 whitespace-pre-wrap">{isi}</p>
    </details>
  );
}

export default async function HalamanAudit() {
  await wajibAdmin();
  const daftar = await daftarAudit(getPrisma());

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <h1 className="text-3xl font-bold">Log Audit</h1>
      <p className="text-sm text-slate-700">Baca saja, terbaru dulu, paling banyak 200 entri. Waktu dalam UTC.</p>
      {daftar.length === 0 ? (
        <p>Belum ada entri.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">Entri log audit terbaru</caption>
            <thead>
              <tr className="border-b border-slate-300">
                {["Waktu (UTC)", "Pelaku", "Aksi", "Jenis objek", "ID objek", "Keterangan"].map((kolom) => (
                  <th key={kolom} scope="col" className="py-2 pr-4">{kolom}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {daftar.map((e) => (
                <tr key={e.id} className="border-b border-slate-200 align-top">
                  <td className="py-2 pr-4 whitespace-nowrap">
                    <time dateTime={e.createdAt.toISOString()}>{waktuUtc(e.createdAt)}</time>
                  </td>
                  {/* Pelaku kosong hanya untuk aksi sistem (indexer). */}
                  <td className="py-2 pr-4 break-all">{e.actor?.email ?? "Sistem (tanpa pengguna)"}</td>
                  <td className="py-2 pr-4">{e.action}</td>
                  <td className="py-2 pr-4">{e.objectType}</td>
                  <td className="py-2 pr-4 font-mono break-all">{e.objectId}</td>
                  <td className="py-2 pr-4 break-words">
                    <Keterangan isi={e.keterangan} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
