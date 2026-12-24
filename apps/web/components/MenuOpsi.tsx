import type { ReactNode } from "react";
import Ikon from "@/components/Ikon";
import Menu from "@/components/Menu";
import { KELAS_TOMBOL_IKON } from "@/lib/styles";

interface MenuOpsiProps {
  /** Nama bendanya, supaya titik tiga di setiap baris punya nama sendiri. */
  milik: string;
  className?: string;
  children: ReactNode;
}

/** Titik tiga berisi pilihan untuk satu benda di dalam daftar. */
export default function MenuOpsi({ milik, className = KELAS_TOMBOL_IKON, children }: MenuOpsiProps) {
  return (
    <Menu lang="en" aria-label={`Options for ${milik}`} className={className} pemicu={<Ikon nama="ellipsis" />}>
      {children}
    </Menu>
  );
}
