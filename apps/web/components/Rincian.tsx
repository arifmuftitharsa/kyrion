import { Fragment, type ReactNode } from "react";

export type BarisRincian = [istilah: string, isi: ReactNode];

interface RincianProps {
  data: BarisRincian[];
  /** Isinya kode yang panjang: hurufnya kecil, dan di layar sempit hanya satu kolom. */
  rapat?: boolean;
}

/** Daftar istilah dan isinya dalam dua kolom. */
export default function Rincian({ data, rapat = false }: RincianProps) {
  return (
    <dl
      className={
        "grid gap-x-6 wrap-anywhere " +
        (rapat
          ? "grid-cols-1 text-xs/normal @2xl/isi:grid-cols-[max-content_minmax(0,1fr)] @2xl/isi:gap-y-1.5"
          : "grid-cols-[max-content_minmax(0,1fr)] gap-y-1.5 text-sm/normal")
      }
    >
      {data.map(([istilah, isi]) => (
        <Fragment key={istilah}>
          <dt className="text-ink-2">{istilah}</dt>
          <dd className={rapat ? "pb-1.5 font-mono @2xl/isi:pb-0" : undefined}>{isi}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
