import { formatWaktu } from "@/lib/format";

/** Tanggal dan jam WIB yang tidak pernah patah di tengah. */
export default function Waktu({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} className="whitespace-nowrap">
      {formatWaktu(iso)}
    </time>
  );
}
