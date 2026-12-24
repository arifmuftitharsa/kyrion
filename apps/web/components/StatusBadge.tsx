import Ikon, { type NamaIkon } from "@/components/Ikon";
import { VERSION_STATUS_LABEL, type VersionStatus } from "@/lib/types";

interface Tampilan {
  ikon: NamaIkon;
  className: string;
}

// Status dibedakan warna, ikon, dan teks sekaligus, sehingga tetap terbaca
// oleh pengguna buta warna maupun pembaca layar (WCAG 1.4.1).
const TAMPILAN: Record<VersionStatus, Tampilan> = {
  DRAF: { ikon: "file-text", className: "bg-amber-soft text-amber-ink" },
  SAH: { ikon: "circle-check", className: "bg-green-soft text-green-ink" },
  DIGANTIKAN: { ikon: "history", className: "bg-fill text-ink-2" },
  DIBATALKAN: { ikon: "ban", className: "bg-red-soft text-red-ink" },
};
const BERLAKU: Tampilan = { ikon: "circle-check", className: "bg-blue text-white" };

interface StatusBadgeProps {
  status: VersionStatus;
  /** Versi inilah yang berlaku hari ini. */
  berlaku?: boolean;
}

export default function StatusBadge({ status, berlaku = false }: StatusBadgeProps) {
  const { ikon, className } = berlaku ? BERLAKU : TAMPILAN[status];

  return (
    <span
      className={
        "inline-flex h-5.5 items-center gap-1 rounded-md pr-1.75 pl-1.25 text-xs font-medium whitespace-nowrap " +
        className
      }
    >
      <Ikon nama={ikon} ukuran={14} />
      {berlaku ? "Berlaku hari ini" : VERSION_STATUS_LABEL[status]}
    </span>
  );
}
