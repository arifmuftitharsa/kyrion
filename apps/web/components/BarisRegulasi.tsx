import Ikon from "@/components/Ikon";
import Tanggal from "@/components/Tanggal";
import Tautan from "@/components/Tautan";
import type { Regulation, Version } from "@/lib/types";

interface BarisRegulasiProps {
  regulasi: Regulation;
  /** Versi yang berlaku hari ini, dihitung halaman lewat lib/domain. */
  berlaku: Version | undefined;
}

/**
 * Satu regulasi di daftar. Seluruh baris bisa diklik lewat tautan pada namanya. Susunannya mengikuti lebar
 * ruang isi: satu kolom di HP, versi di kanan mulai 42 rem, kategori menjadi kolom sendiri mulai 56 rem.
 */
export default function BarisRegulasi({ regulasi, berlaku }: BarisRegulasiProps) {
  return (
    <li className="border-b border-line">
      <article
        className={
          "relative isolate grid grid-cols-[minmax(0,1fr)_1.25rem] items-center gap-x-6 gap-y-0.5 py-3.25 text-sm " +
          "text-ink-2 @2xl/isi:grid-cols-[minmax(0,1fr)_13.5rem_1.25rem] @2xl/isi:py-3.75 " +
          "@4xl/isi:grid-cols-[minmax(0,1fr)_13rem_13.5rem_1.25rem] " +
          "before:absolute before:-inset-x-2 before:inset-y-0 before:-z-1 before:rounded-[0.625rem] before:bg-fill " +
          "before:opacity-0 hover:before:opacity-100 has-focus-visible:before:opacity-100 " +
          "has-focus-visible:before:outline-2 has-focus-visible:before:-outline-offset-2 " +
          "has-focus-visible:before:outline-blue @2xl/isi:before:-inset-x-3"
        }
      >
        <h2 className="text-base/snug font-medium text-ink">
          <Tautan href={`/regulasi/${regulasi.slug}`} className="outline-none after:absolute after:inset-0">
            {regulasi.name}
          </Tautan>
        </h2>
        {regulasi.description && <p className="col-start-1 hidden truncate @2xl/isi:block">{regulasi.description}</p>}
        <p className="order-1 col-start-1 @2xl/isi:order-none @4xl/isi:col-start-2 @4xl/isi:row-[1/span_2]">
          {regulasi.category}
        </p>
        <p
          className={
            "flex flex-wrap items-center gap-x-1.5 " +
            "@2xl/isi:col-start-2 @2xl/isi:row-[1/span_3] @2xl/isi:grid " +
            "@2xl/isi:grid-cols-[1.125rem_minmax(0,1fr)] @2xl/isi:gap-x-1.75 " +
            "@4xl/isi:col-start-3 @4xl/isi:row-[1/span_2]"
          }
        >
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${berlaku ? "bg-blue" : "border-[1.5px] border-control"}`}
          />
          {berlaku ? (
            <>
              <span className="font-medium text-ink">Versi {berlaku.versionNumber}</span>{" "}
              <span className="@2xl/isi:col-start-2">
                sejak <Tanggal iso={berlaku.effectiveDate} />
              </span>
            </>
          ) : (
            <span className="text-ink-3">
              {regulasi.versions.length > 0 ? "Belum ada versi berlaku hari ini" : "Belum ada versi"}
            </span>
          )}
        </p>
        <span
          className={
            "col-start-2 row-[1/span_3] text-ink-3 " +
            "@2xl/isi:col-start-3 @4xl/isi:col-start-4 @4xl/isi:row-[1/span_2]"
          }
        >
          <Ikon nama="chevron-right" />
        </span>
      </article>
    </li>
  );
}
