import type { CSSProperties } from "react";
import type { MasaBerlaku } from "@/lib/domain/versi";
import type { Version } from "@/lib/types";

const SETAHUN = 365;
/** Banyaknya versi yang digambar di tiap sisi versi berlaku; di ruang sempit hanya satu. */
const TETANGGA = 2;

const WARNA: Record<MasaBerlaku<Version>["waktu"], string> = {
  LALU: "bg-fill-2",
  BERLAKU: "bg-blue",
  NANTI: "bg-[repeating-linear-gradient(135deg,var(--color-fill-2)_0_4px,#fff_4px_7px)]",
};

/** Nomor hari kalender, supaya selisih dua tanggal berupa jumlah hari. */
const nomorHari = (iso: string) => Date.parse(iso) / 86_400_000;

/** Lebar ruas (hari) dan letak hari ini di dalamnya (persen). */
function ukurRuas({ versi, sampai }: MasaBerlaku<Version>, today: string) {
  const [mulai, hariIni] = [nomorHari(versi.effectiveDate), nomorHari(today)];
  // Versi yang belum punya hari terakhir digambar sampai setahun ke depan.
  const akhir = sampai ? nomorHari(sampai) + 1 : Math.max(mulai, hariIni) + SETAHUN;
  return { lebar: akhir - mulai, letak: ((hariIni - mulai) / (akhir - mulai)) * 100 };
}

interface PitaMasaBerlakuProps {
  /** Terbaru lebih dulu, dari hitungMasaBerlaku. */
  masa: MasaBerlaku<Version>[];
  today: string;
}

/**
 * Letak hari ini di antara versi sebelum dan sesudahnya; lebar ruas mengikuti lama berlakunya.
 * Hanya gambar: isinya sudah tertulis di riwayat versi, jadi disembunyikan dari pembaca layar.
 */
export default function PitaMasaBerlaku({ masa, today }: PitaMasaBerlakuProps) {
  // Versi lalu tanpa hari terakhir kalah dari versi bertanggal sama, jadi tidak pernah berlaku.
  const digambar = masa.filter((m) => m.sampai || m.waktu !== "LALU");
  const kini = digambar.findIndex((m) => m.waktu === "BERLAKU");
  if (kini < 0 || digambar.length < 2) return null;

  const ruas = digambar
    .map((m, i) => ({ ...m, ...ukurRuas(m, today), jarak: Math.abs(i - kini) }))
    .filter((r) => r.jarak <= TETANGGA)
    .reverse();

  return (
    <ol aria-hidden="true" className="flex gap-0.75 pb-6">
      {ruas.map(({ versi, waktu, lebar, letak, jarak }, i) => {
        const berlaku = waktu === "BERLAKU";
        return (
          <li
            key={versi.id}
            style={{ flexGrow: lebar, "--letak": berlaku ? `${letak}%` : undefined } as CSSProperties}
            className={`relative basis-0 ${berlaku ? "min-w-22" : "min-w-17"} ${
              jarak > 1 ? "hidden @2xl/isi:block" : ""
            }`}
          >
            <span className={`block truncate pb-1.5 text-xs ${berlaku ? "font-medium" : "text-ink-2"}`}>
              {versi.versionNumber}
            </span>
            <span
              className={`block h-2.5 rounded-xs forced-color-adjust-none ${WARNA[waktu]} ${
                i === 0 ? "rounded-l-[0.3125rem]" : ""
              } ${i === ruas.length - 1 ? "rounded-r-[0.3125rem]" : ""}`}
            />
            {berlaku && (
              <>
                <span
                  className={
                    "absolute -bottom-1.5 left-(--letak) -ml-px h-5 w-0.5 bg-ink shadow-[0_0_0_2px_#fff] " +
                    "forced-color-adjust-none"
                  }
                />
                <span
                  className={
                    "absolute top-full left-[clamp(1.5rem,var(--letak),calc(100%-1.5rem))] mt-2 -translate-x-1/2 " +
                    "text-xs font-medium whitespace-nowrap"
                  }
                >
                  Hari ini
                </span>
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}
