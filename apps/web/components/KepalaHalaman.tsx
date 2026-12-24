import type { ReactNode } from "react";
import Ikon from "@/components/Ikon";
import Tautan from "@/components/Tautan";

type Bahasa = "en" | "id";

interface KepalaHalamanProps {
  judul: string;
  /** Nama halaman berbahasa Inggris; nama regulasi dan istilah resmi berbahasa Indonesia. */
  bahasa?: Bahasa;
  kembali?: { href: string; label: string; bahasa?: Bahasa };
  /** Tombol di kanan judul; turun ke bawah penjelasan di layar sempit. */
  aksi?: ReactNode;
  /** Penjelasan di bawah judul. */
  children?: ReactNode;
}

export default function KepalaHalaman({ judul, bahasa = "en", kembali, aksi, children }: KepalaHalamanProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="grid min-w-[min(100%,16rem)] flex-1 grid-cols-1 gap-1.5">
        {kembali && (
          <Tautan
            href={kembali.href}
            lang={kembali.bahasa ?? "en"}
            className={
              "-mt-3 -mb-1.5 -ml-1.25 inline-flex min-h-kontrol w-fit max-w-full items-center gap-0.5 rounded-md pr-1.5 " +
              "text-sm text-ink-2 hover:bg-fill hover:text-ink"
            }
          >
            <Ikon nama="chevron-left" />
            <span className="truncate">{kembali.label}</span>
          </Tautan>
        )}
        <h1 lang={bahasa} className="text-2xl/tight font-semibold tracking-tight text-balance">
          {judul}
        </h1>
        {children && <div className="grid max-w-[68ch] grid-cols-1 gap-1.5 text-pretty text-ink-2">{children}</div>}
      </div>
      {aksi && <div className="flex flex-wrap items-center gap-2.5">{aksi}</div>}
    </header>
  );
}
