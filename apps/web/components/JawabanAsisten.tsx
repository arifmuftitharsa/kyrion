// Satu jawaban asisten. Semua teks dirender sebagai teks biasa (JSX meng-escape): tanpa HTML dan markdown.
import type { ResponsTanya } from "@/lib/asisten/kontrak";
import type { SitasiUi } from "@/lib/asisten/tanya";
import { formatDate } from "@/lib/format";

const ALASAN: Record<NonNullable<ResponsTanya["alasan"]>, string> = {
  di_luar_cakupan: "di luar cakupan regulasi kampus",
  tidak_ada_konteks: "tidak ada bagian regulasi yang relevan",
  versi_tidak_tersedia: "versi yang berlaku belum tersedia",
  tidak_terverifikasi: "jawaban tidak lolos pemeriksaan sumber",
  batas_langkah: "batas langkah pencarian tercapai",
  diblokir_model: "diblokir oleh penyaring model",
  tanggal_tidak_sah: "tanggal tidak sah",
};

interface JawabanAsistenProps {
  status: ResponsTanya["status"] | null;
  jawaban: string;
  sitasi: SitasiUi[];
  /** Tiga berikut hanya ada pada jawaban yang baru diterima; tidak disimpan di messages. */
  tanggalAcuan?: string | null;
  regulasiBelumTersedia?: string[];
  alasan?: ResponsTanya["alasan"];
}

export default function JawabanAsisten({
  status,
  jawaban,
  sitasi,
  tanggalAcuan,
  regulasiBelumTersedia = [],
  alasan,
}: JawabanAsistenProps) {
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-sm font-medium text-slate-600">{status === "TOLAK" ? "Asisten (tidak dijawab)" : "Asisten"}</p>
      <p className="whitespace-pre-wrap break-words">{jawaban}</p>
      {status === "TOLAK" && alasan && <p className="text-sm text-slate-700">Alasan: {ALASAN[alasan]}.</p>}
      {sitasi.length > 0 && (
        <div className="text-sm">
          <p className="font-medium">Sumber</p>
          <ul className="list-disc pl-5">
            {sitasi.map((s, i) => (
              <li key={i}>
                {s.regulasi}, versi {s.versi}
                {s.heading && `, ${s.heading}`}
              </li>
            ))}
          </ul>
        </div>
      )}
      {tanggalAcuan && (
        <p className="text-sm text-slate-700">Dicari di versi yang berlaku per tanggal {formatDate(tanggalAcuan)}.</p>
      )}
      {regulasiBelumTersedia.length > 0 && (
        <p className="text-sm text-amber-800">
          Regulasi ini belum tersedia untuk dicari: {regulasiBelumTersedia.join(", ")}.
        </p>
      )}
    </div>
  );
}
