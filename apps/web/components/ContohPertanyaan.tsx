import Ikon, { type NamaIkon } from "@/components/Ikon";

const CONTOH: [NamaIkon, string][] = [
  ["calendar-off", "Apa syarat cuti akademik?"],
  ["calendar-days", "Kapan masa UAS semester ganjil?"],
  ["hourglass", "Berapa lama masa studi paling lama?"],
];

interface ContohPertanyaanProps {
  onPilih: (pertanyaan: string) => void;
  className: string;
}

/** Tiga pertanyaan yang langsung terkirim bila diklik: kartu di layar lebar, baris di HP. */
export default function ContohPertanyaan({ onPilih, className }: ContohPertanyaanProps) {
  return (
    <ul className={`grid grid-cols-1 md:grid-cols-3 md:gap-2.5 ${className}`}>
      {CONTOH.map(([ikon, pertanyaan]) => (
        <li key={pertanyaan} className="grid">
          <button
            type="button"
            onClick={() => onPilih(pertanyaan)}
            className={
              "grid grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-3 px-1 py-3 text-left text-sm/[1.45] " +
              "transition-colors max-md:border-t max-md:border-line md:grid-cols-1 md:content-start " +
              "md:justify-items-start md:rounded-kartu md:bg-ground md:px-4 md:pt-3.5 md:pb-4 md:hover:bg-fill-2"
            }
          >
            <span className="text-ink-3">
              <Ikon nama={ikon} ukuran={20} />
            </span>
            <span>{pertanyaan}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
