import Ikon from "@/components/Ikon";
import PitaMasaBerlaku from "@/components/PitaMasaBerlaku";
import RentangBerlaku from "@/components/RentangBerlaku";
import StatusBadge from "@/components/StatusBadge";
import Tanggal from "@/components/Tanggal";
import TautanTombol from "@/components/TautanTombol";
import type { MasaBerlaku } from "@/lib/domain/versi";
import { kelasTombol } from "@/lib/styles";
import type { Version } from "@/lib/types";

interface VersiBerlakuProps {
  /** Minimal satu versi, terbaru lebih dulu, dari hitungMasaBerlaku. */
  masa: MasaBerlaku<Version>[];
  /** Tanggal acuan WIB (ISO "YYYY-MM-DD") yang sama dengan yang dipakai menghitung `masa`. */
  today: string;
  /** Pembuat URL unduh berkas versi; tanpa prop ini (peran non-admin) pengguna diarahkan bertanya. */
  tautanBerkas?: (versionId: string) => string;
}

/** Jawaban atas pertanyaan utama halaman regulasi: versi mana yang berlaku hari ini. */
export default function VersiBerlaku({ masa, today, tautanBerkas }: VersiBerlakuProps) {
  const berlaku = masa.find((m) => m.waktu === "BERLAKU");

  return (
    <section
      aria-label="Versi yang berlaku hari ini"
      className="grid grid-cols-1 gap-5.5 rounded-kartu border border-line-2 px-4 py-4.5 md:p-6"
    >
      {berlaku ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <StatusBadge status={berlaku.versi.status} berlaku />
              <h2 className="mt-2.5 text-2xl/tight font-semibold tracking-tight md:text-[1.75rem]/tight">
                Versi {berlaku.versi.versionNumber}
              </h2>
              <p className="text-ink-2">
                <RentangBerlaku {...berlaku} />
              </p>
            </div>
            {!tautanBerkas && (
              <TautanTombol href="/tanya" ragam="utama">
                <Ikon nama="message-square" />
                Ask a question
              </TautanTombol>
            )}
            {/* Bukan Link: Link mengambil alamat tujuannya lebih dulu, sehingga berkas ikut terunduh diam-diam. */}
            {tautanBerkas && berlaku.versi.fileSize !== null && (
              <a href={tautanBerkas(berlaku.versi.id)} lang="en" className={kelasTombol("utama")}>
                <Ikon nama="download" />
                Download PDF
              </a>
            )}
          </div>
          <PitaMasaBerlaku masa={masa} today={today} />
        </>
      ) : (
        <div>
          <h2 className="text-lg/snug font-semibold tracking-tight">Belum ada versi berlaku hari ini</h2>
          <p className="mt-1 text-ink-2">
            Versi pertama mulai berlaku <Tanggal iso={masa.at(-1)!.versi.effectiveDate} />.
          </p>
        </div>
      )}
    </section>
  );
}
