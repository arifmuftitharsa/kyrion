import type { ReactNode } from "react";
import Ikon, { type NamaIkon } from "@/components/Ikon";

interface KosongProps {
  ikon: NamaIkon;
  judul: string;
  /** Paling banyak satu langkah berikutnya. */
  aksi?: ReactNode;
  /** Mengisi seluruh halaman, jadi judulnya menjadi judul halaman. */
  halaman?: boolean;
  children: ReactNode;
}

/** Tempat yang tidak punya isi untuk ditampilkan: apa yang terjadi, lalu langkah berikutnya. */
export default function Kosong({ ikon, judul, aksi, halaman = false, children }: KosongProps) {
  const Judul = halaman ? "h1" : "h2";

  return (
    <div className="grid justify-items-center gap-2 px-4 py-14 text-center wrap-anywhere">
      <span className="mb-1 text-ink-3">
        <Ikon nama={ikon} ukuran={halaman ? 40 : 32} />
      </span>
      <Judul
        className={`font-semibold tracking-tight text-balance ${halaman ? "text-2xl/tight" : "text-lg/snug"}`}
      >
        {judul}
      </Judul>
      <p className="max-w-[68ch] text-pretty text-ink-2">{children}</p>
      {aksi && <div className="mt-2">{aksi}</div>}
    </div>
  );
}
