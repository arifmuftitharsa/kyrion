import Tanggal from "@/components/Tanggal";
import type { MasaBerlaku } from "@/lib/domain/versi";
import type { Version } from "@/lib/types";

/** "1 Agustus 2025 – 31 Juli 2027", "1 Agustus 2026 – sekarang", atau "Mulai berlaku 1 Agustus 2027". */
export default function RentangBerlaku({ versi, sampai, waktu }: MasaBerlaku<Version>) {
  const mulai = <Tanggal iso={versi.effectiveDate} />;

  if (waktu === "NANTI") return <>Mulai berlaku {mulai}</>;
  if (sampai) {
    return (
      <>
        {mulai} – <Tanggal iso={sampai} />
      </>
    );
  }
  return waktu === "BERLAKU" ? <>{mulai} – sekarang</> : mulai;
}
