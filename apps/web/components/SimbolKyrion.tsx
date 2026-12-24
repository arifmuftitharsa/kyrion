// Simbol Kyrion: dua mata rantai yang saling mengunci, dari satu bentuk kait yang diputar empat kali.
// Arti, warna, dan aturan pakainya ada di docs/merek/README.md.
export const KAIT = "M-9 3.5V-10a9 9 0 0 1 18 0h-4.5a4.5 4.5 0 0 0-9 0V3.5z";

/** Simbol tanpa nama. Hanya hiasan, jadi disembunyikan dari pembaca layar. */
export default function SimbolKyrion({ ukuran, className = "" }: { ukuran: number; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="-16.2 -16.2 32.4 32.4"
      width={ukuran}
      height={ukuran}
      className={`shrink-0 ${className}`}
    >
      <g className="fill-ink forced-colors:fill-[CanvasText]">
        <path d={KAIT} transform="rotate(45)" />
        <path d={KAIT} transform="rotate(225)" />
      </g>
      <g className="fill-blue">
        <path d={KAIT} transform="rotate(135)" />
        <path d={KAIT} transform="rotate(315)" />
      </g>
    </svg>
  );
}
