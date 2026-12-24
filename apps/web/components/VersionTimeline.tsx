import Ikon from "@/components/Ikon";
import RentangBerlaku from "@/components/RentangBerlaku";
import StatusBadge from "@/components/StatusBadge";
import type { MasaBerlaku } from "@/lib/domain/versi";
import { KELAS_TOMBOL_IKON } from "@/lib/styles";
import type { Version } from "@/lib/types";

interface VersionTimelineProps {
  /** Terbaru lebih dulu, dari hitungMasaBerlaku. */
  masa: MasaBerlaku<Version>[];
  /** Pembuat URL unduh berkas versi; tanpa prop ini tidak ada tautan unduh (peran non-admin). */
  tautanBerkas?: (versionId: string) => string;
}

export default function VersionTimeline({ masa, tautanBerkas }: VersionTimelineProps) {
  return (
    // <ol> dipakai karena urutan riwayat versi bermakna (kronologis).
    <ol className="border-t border-line">
      {masa.map((m) => (
        <li key={m.versi.id} className="flex items-center gap-4 border-b border-line py-3.5">
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="min-w-0 font-semibold">Versi {m.versi.versionNumber}</h3>
              <StatusBadge status={m.versi.status} berlaku={m.waktu === "BERLAKU"} />
            </div>
            <p className="text-sm text-ink-2">
              <RentangBerlaku {...m} />
            </p>
          </div>
          {/* <a> biasa seperti di VersiBerlaku: Link akan mengambil berkasnya lebih dulu. */}
          {tautanBerkas && m.versi.fileSize !== null && (
            <a
              href={tautanBerkas(m.versi.id)}
              aria-label={`Download PDF, ${m.versi.versionNumber}`}
              lang="en"
              className={KELAS_TOMBOL_IKON}
            >
              <Ikon nama="download" />
            </a>
          )}
        </li>
      ))}
    </ol>
  );
}
