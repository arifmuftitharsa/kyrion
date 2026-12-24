// Satu jawaban asisten. Semua teks dirender sebagai teks biasa (JSX meng-escape): tanpa HTML dan markdown.
import type { ReactNode } from "react";
import Ikon from "@/components/Ikon";
import Kabar from "@/components/Kabar";
import SimbolKyrion from "@/components/SimbolKyrion";
import Tanggal from "@/components/Tanggal";
import type { ResponsTanya } from "@/lib/asisten/kontrak";
import { daftarSumber } from "@/lib/asisten/sumber";
import type { SitasiUi } from "@/lib/asisten/tanya";

const ALASAN: Record<NonNullable<ResponsTanya["alasan"]>, string> = {
  di_luar_cakupan: "di luar cakupan regulasi kampus",
  tidak_ada_konteks: "tidak ada bagian regulasi yang relevan",
  versi_tidak_tersedia: "versi yang berlaku belum tersedia",
  tidak_terverifikasi: "jawaban tidak lolos pemeriksaan sumber",
  batas_langkah: "batas langkah pencarian tercapai",
  diblokir_model: "diblokir oleh penyaring model",
  tanggal_tidak_sah: "tanggal tidak sah",
};

function DaftarSumber({ sitasi }: { sitasi: SitasiUi[] }) {
  return (
    <section className="rounded-xl border border-line-2 text-sm/[1.45]">
      <h2 className="px-3.5 py-2.5 text-xs font-medium text-ink-2">Sumber</h2>
      <ul>
        {daftarSumber(sitasi).map(({ regulasi, keterangan }) => (
          <li key={`${regulasi} ${keterangan}`} className="flex gap-2.5 border-t border-line px-3.5 py-2.5">
            <span className="mt-px text-ink-3">
              <Ikon nama="file-text" />
            </span>
            <span className="min-w-0">
              <strong className="block font-medium">{regulasi}</strong>
              <span className="block text-ink-2">{keterangan}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface JawabanAsistenProps {
  status: ResponsTanya["status"] | null;
  jawaban: string;
  sitasi: SitasiUi[];
  /** Tiga berikut hanya ada pada jawaban yang baru diterima; tidak disimpan di messages. */
  tanggalAcuan?: string | null;
  regulasiBelumTersedia?: string[];
  alasan?: ResponsTanya["alasan"];
  /** Pilihan tanya balik. */
  children?: ReactNode;
}

export default function JawabanAsisten({
  status,
  jawaban,
  sitasi,
  tanggalAcuan,
  regulasiBelumTersedia = [],
  alasan,
  children,
}: JawabanAsistenProps) {
  return (
    <article
      aria-label="Jawaban asisten"
      className="grid grid-cols-1 gap-x-3.5 gap-y-2 md:grid-cols-[1.75rem_minmax(0,1fr)]"
    >
      <SimbolKyrion ukuran={26} className="mt-px" />
      <div className="grid grid-cols-1 gap-4 leading-[1.7] wrap-anywhere">
        <p className="whitespace-pre-wrap">{jawaban}</p>
        {status === "TOLAK" && (
          <p className="text-sm text-ink-2">Tidak dijawab{alasan && `: ${ALASAN[alasan]}`}.</p>
        )}
        {sitasi.length > 0 && <DaftarSumber sitasi={sitasi} />}
        {tanggalAcuan && (
          <p className="text-sm text-ink-2">
            Dicari di versi yang berlaku per tanggal <Tanggal iso={tanggalAcuan} />.
          </p>
        )}
        {regulasiBelumTersedia.length > 0 && (
          <Kabar ragam="kuning" ikon="info">
            Regulasi ini belum tersedia untuk dicari: {regulasiBelumTersedia.join(", ")}.
          </Kabar>
        )}
        {children}
      </div>
    </article>
  );
}
