// Dua mata rantai yang saling mengunci, dari satu bentuk kait yang diputar empat kali.
// Arti, warna, dan aturan pakainya ada di docs/merek/README.md.
export const KAIT = "M-9 3.5V-10a9 9 0 0 1 18 0h-4.5a4.5 4.5 0 0 0-9 0V3.5z";

export default function LogoKyrion({ tinggi = 28 }: { tinggi?: number }) {
  return (
    <svg role="img" aria-label="Kyrion" viewBox="-16.2 -16.2 162 32.4" width={tinggi * 5} height={tinggi}>
      <g className="fill-ink forced-colors:fill-[CanvasText]">
        <path d={KAIT} transform="rotate(45)" />
        <path d={KAIT} transform="rotate(225)" />
        {/* Huruf KYRION sebagai outline. */}
        <path d="M40.85 9.64 31.53-.4l9.13-9.24h3.74L34.41.32v-1.61L44.67 9.64Zm-11.78 0V-9.64h2.91V9.64Zm26.74-7.77L48.26-9.64h3.37l5.98 9.29h-1.52l5.97-9.29h3.32l-7.6 11.51Zm-.41 7.77V.01h2.87v9.63Zm18.12-8.3v-2.38h5.06q1.55 0 2.42-.81t.87-2.23q0-1.3-.86-2.17-.85-.87-2.4-.87h-5.09v-2.52h5.17q1.83 0 3.2.72t2.13 1.96q.76 1.25.76 2.82 0 1.66-.76 2.9-.76 1.23-2.13 1.9-1.37.68-3.2.68Zm-1.97 8.3V-9.64h2.91V9.64Zm10.85 0-6.86-8.52 2.71-.94 7.8 9.46Zm10.28 0V-9.64h2.91V9.64Zm20.1.28q-2.05 0-3.83-.78-1.79-.77-3.13-2.13t-2.1-3.17-.76-3.88q0-2.05.76-3.85.76-1.79 2.09-3.15t3.09-2.12 3.82-.76q2.08 0 3.85.76t3.09 2.12 2.09 3.17.76 3.86q0 2.07-.74 3.88-.75 1.81-2.09 3.16-1.34 1.34-3.1 2.11-1.76.78-3.8.78m-.06-2.77q2.02 0 3.54-.93 1.52-.92 2.4-2.54t.87-3.72q0-1.55-.5-2.85t-1.41-2.26-2.16-1.47q-1.24-.53-2.74-.53-1.99 0-3.51.91-1.52.92-2.39 2.51t-.88 3.69q0 1.58.5 2.9.5 1.33 1.4 2.27T110 6.61t2.72.54m17.17 2.49V-9.64h2.02l.89 3.35V9.64Zm13.36 0L131.55-5.8l.36-3.84 11.7 15.44Zm0 0-.88-3.13V-9.64h2.9V9.64Z" />
      </g>
      <g className="fill-blue">
        <path d={KAIT} transform="rotate(135)" />
        <path d={KAIT} transform="rotate(315)" />
      </g>
    </svg>
  );
}
