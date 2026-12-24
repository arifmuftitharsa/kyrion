import type { ReactNode } from "react";
import Ikon, { type NamaIkon } from "@/components/Ikon";

interface KosongProps {
  ikon: NamaIkon;
  judul: string;
  /** Paling banyak satu langkah berikutnya. */
  aksi?: ReactNode;
  children: ReactNode;
}

/** Halaman yang tidak punya isi untuk ditampilkan: apa yang terjadi, lalu langkah berikutnya. */
export default function Kosong({ ikon, judul, aksi, children }: KosongProps) {
  return (
    <div className="grid justify-items-center gap-2 px-4 py-14 text-center">
      <span className="mb-1 text-ink-3">
        <Ikon nama={ikon} ukuran={40} />
      </span>
      <h1 className="text-2xl/tight font-semibold tracking-tight text-balance">{judul}</h1>
      <p className="max-w-[68ch] text-pretty text-ink-2">{children}</p>
      {aksi && <div className="mt-2">{aksi}</div>}
    </div>
  );
}
