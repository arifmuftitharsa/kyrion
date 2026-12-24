import Ikon, { type NamaIkon } from "@/components/Ikon";
import Kartu from "@/components/Kartu";
import Rincian, { type BarisRincian } from "@/components/Rincian";
import Tanggal from "@/components/Tanggal";
import {
  JUDUL_HASIL,
  TEKS_ALASAN,
  type HasilVerifikasi,
  type HasilVerifikasiKode,
  type MetadataVersi,
} from "@/lib/crypto/hasil-verifikasi";
import { VERSION_STATUS_LABEL } from "@/lib/types";

// Hasilnya dinyatakan dengan kata; ikon dan warna hanya penguat.
const TAMPILAN: Record<HasilVerifikasiKode, { ikon: NamaIkon; className: string }> = {
  "asli-sah": { ikon: "shield-check", className: "bg-green-soft text-green-ink" },
  "asli-digantikan": { ikon: "history", className: "bg-amber-soft text-amber-ink" },
  "tidak-cocok": { ikon: "shield-x", className: "bg-red-soft text-red-ink" },
};

const rincianVersi = ({ regulasi, nomorVersi, tanggalBerlaku, status }: MetadataVersi): BarisRincian[] => [
  ["Regulasi", regulasi],
  ["Versi", nomorVersi],
  ["Mulai berlaku", <Tanggal key="tanggal" iso={tanggalBerlaku} />],
  ...(status ? [["Status", VERSION_STATUS_LABEL[status]] satisfies BarisRincian] : []),
];

/** Satu kartu per versi yang sidiknya sama; satu kartu "Tidak cocok" bila tidak ada (F-33). */
export default function HasilVerifikasiBerkas({ hasil }: { hasil: HasilVerifikasi[] }) {
  return hasil.map(({ hasil: kode, alasan, versi }, i) => (
    <Kartu key={i}>
      <div className="flex items-start gap-3.5">
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${TAMPILAN[kode].className}`}>
          <Ikon nama={TAMPILAN[kode].ikon} ukuran={24} />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg/snug font-semibold tracking-tight">{JUDUL_HASIL[kode]}</h2>
          <p className="text-ink-2">{TEKS_ALASAN[alasan]}</p>
        </div>
      </div>
      {versi && <Rincian data={rincianVersi(versi)} />}
    </Kartu>
  ));
}
