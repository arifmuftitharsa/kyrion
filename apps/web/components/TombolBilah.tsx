"use client";

import Ikon from "@/components/Ikon";
import { BILAH_TUTUP, KUKI_BILAH } from "@/lib/bilah";
import { KELAS_TOMBOL_IKON } from "@/lib/styles";

const SETAHUN = 365 * 24 * 60 * 60;

/** Melipat atau membentangkan bilah sisi. Pilihannya disimpan di cookie agar HTML berikutnya sudah sesuai. */
function aturBilah(tutup: boolean) {
  const aman = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${KUKI_BILAH}=${BILAH_TUTUP}; Path=/; SameSite=Lax; Max-Age=${tutup ? SETAHUN : 0}${aman}`;
  if (tutup) document.body.dataset.bilah = BILAH_TUTUP;
  else delete document.body.dataset.bilah;
  // Tombol yang baru ditekan ikut hilang, jadi fokus pindah ke pasangannya.
  document.getElementById(idTombol(!tutup))?.focus();
}

const idTombol = (menutup: boolean) => (menutup ? "lipat-bilah" : "bentangkan-bilah");

/** Hanya untuk layar lebar: yang menutup ada di panel, yang membuka ada di bilah atas. */
export default function TombolBilah({ menutup = false }: { menutup?: boolean }) {
  return (
    <button
      type="button"
      id={idTombol(menutup)}
      onClick={() => aturBilah(menutup)}
      aria-label={menutup ? "Close sidebar" : "Open sidebar"}
      aria-expanded={menutup}
      lang="en"
      className={`${KELAS_TOMBOL_IKON} max-lg:hidden`}
    >
      <Ikon nama="panel-left" ukuran={20} />
    </button>
  );
}
