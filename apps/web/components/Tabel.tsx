import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { KELAS_BARIS } from "@/lib/styles";

interface TabelProps {
  /** Nama tabel untuk pembaca layar. */
  keterangan: string;
  /** Judul kolom data; kolom tombol di ujung kanan ditambahkan di sini. */
  kolom: string[];
  /** Lebar semua kolom di ruang lebar, termasuk kolom tombol (nilai grid-template-columns). */
  lebar: string;
  /** Baris dari komponen Baris. */
  children: ReactNode;
}

/**
 * Tabel Admin: di ruang sempit setiap barisnya bertumpuk, mulai `@tabel` kolomnya sejajar lewat grid. Karena
 * `display`-nya bukan bawaan tabel, perannya ditulis sendiri supaya tetap dibaca sebagai tabel.
 */
export default function Tabel({ keterangan, kolom, lebar, children }: TabelProps) {
  return (
    <table
      role="table"
      className="block border-t border-line text-sm @tabel/isi:border-t-0"
      style={{ "--lebar-kolom": lebar } as CSSProperties}
    >
      <caption className="sr-only">{keterangan}</caption>
      <thead role="rowgroup" className="sr-only @tabel/isi:not-sr-only @tabel/isi:block">
        <tr
          role="row"
          className="grid grid-cols-(--lebar-kolom) gap-x-4 border-b border-line-2 py-2 text-left text-xs text-ink-2"
        >
          {[...kolom, "Aksi"].map((judul, i) => (
            <th key={judul} role="columnheader" scope="col" className="font-medium">
              <span className={i === kolom.length ? "sr-only" : undefined}>{judul}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="block">
        {children}
      </tbody>
    </table>
  );
}

interface BarisProps {
  /** Ada tombol di samping titik tiga, jadi di ruang sempit isinya memberi tempat lebih lebar. */
  bertombol?: boolean;
  children: ReactNode;
}

export function Baris({ bertombol = false, children }: BarisProps) {
  return (
    <tr
      role="row"
      className={
        `${KELAS_BARIS} flex flex-wrap items-center gap-x-3.5 gap-y-0.5 border-b border-line pt-4 pb-3.5 ` +
        `${bertombol ? "pr-36" : "pr-11"} @tabel/isi:grid @tabel/isi:grid-cols-(--lebar-kolom) @tabel/isi:gap-x-4 ` +
        "@tabel/isi:py-3 @tabel/isi:pr-0"
      }
    >
      {children}
    </tr>
  );
}

export function Sel({ className = "", ...sisa }: ComponentProps<"td">) {
  return (
    <td role="cell" {...sisa} className={`min-w-0 wrap-anywhere text-ink-2 @tabel/isi:text-ink ${className}`} />
  );
}

interface SelNamaProps {
  /** Di ruang sempit, sel berikutnya ikut di baris pertama. */
  sebaris?: boolean;
  children: ReactNode;
}

/** Sel pertama: nama bendanya. */
export function SelNama({ sebaris = false, children }: SelNamaProps) {
  return (
    <td
      role="cell"
      className={
        `min-w-0 text-base/6 font-medium wrap-anywhere @tabel/isi:text-sm/normal ` +
        (sebaris ? "max-w-full" : "basis-full")
      }
    >
      {children}
    </td>
  );
}

/** Sel terakhir: tombol. Di ruang sempit menempel di kanan, sejajar baris pertama. */
export function SelAksi({ children }: { children: ReactNode }) {
  return (
    <td
      role="cell"
      className={
        "absolute top-[calc(1.75rem-var(--spacing-kontrol)/2)] -right-2.5 flex items-center justify-end gap-1 " +
        "@tabel/isi:relative @tabel/isi:top-0 @tabel/isi:right-0"
      }
    >
      {children}
    </td>
  );
}
