"use client";

import type { ReactNode } from "react";
import { useLinkStatus } from "next/link";
import { useAlamatTampil } from "@/components/PercakapanTampil";
import Tautan from "@/components/Tautan";
import { ALAMAT_TANYA, menuAktif } from "@/lib/menu";

/** Membaca status Link pembungkusnya; tidak pernah menunggu di dalam <a> biasa. */
function Penunggu() {
  const { pending } = useLinkStatus();
  return pending && <span aria-hidden="true" className="penunggu ml-auto text-ink-3" />;
}

/** Satu baris di panel menu; menandai halaman yang sedang terbuka dan yang sedang dimuat. */
export default function TautanPanel({ href, children }: { href: string; children: ReactNode }) {
  // New chat dimuat penuh: percakapan baru juga beralamat /tanya, dan Link ke alamat yang sama tidak mengosongkannya.
  const Elemen = href === ALAMAT_TANYA ? "a" : Tautan;

  return (
    <Elemen
      href={href}
      aria-current={menuAktif(href, useAlamatTampil()) ? "page" : undefined}
      className={
        "flex min-h-kontrol items-center gap-2.5 rounded-lg px-2 py-1 text-sm transition-colors hover:bg-fill-2 " +
        "aria-[current]:bg-fill-2 aria-[current]:font-medium [&>svg]:text-ink-2 aria-[current]:[&>svg]:text-ink " +
        "forced-colors:aria-[current]:outline-1 forced-colors:aria-[current]:-outline-offset-1"
      }
    >
      {children}
      <Penunggu />
    </Elemen>
  );
}
