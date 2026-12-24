import { formatDate } from "@/lib/format";

/** Tanggal yang tidak pernah patah di tengah. */
export default function Tanggal({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} className="whitespace-nowrap">
      {formatDate(iso)}
    </time>
  );
}
