"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * Wadah panel menu: laci (popover) di bawah 1024 px, menempel di kiri di atasnya kecuali sedang dilipat.
 * Membuka, menutup dengan Esc atau klik di luar, dan mengembalikan fokus dikerjakan peramban.
 */
export default function Laci({ id, children }: { id: string; children: ReactNode }) {
  const wadah = useRef<HTMLDivElement>(null);
  const jalur = usePathname();
  const tutup = () => {
    wadah.current?.togglePopover?.(false);
  };

  // Fungsi pembersih berjalan saat alamat berganti: laci baru tertutup setelah halaman tujuan tampil, sehingga
  // penunggu di tautan yang diketuk terlihat, dan laci yang dibuka sebelum JavaScript siap tidak ikut tertutup.
  useEffect(() => tutup, [jalur]);

  // Tautan ke halaman yang sedang terbuka tidak mengubah alamat, jadi ditutup di sini.
  function saatDiklik(e: MouseEvent) {
    if ((e.target as Element).closest("a")?.pathname === jalur) tutup();
  }

  return (
    <div
      ref={wadah}
      id={id}
      popover="auto"
      data-kerangka
      onClick={saatDiklik}
      className={
        "fixed inset-y-0 right-auto left-0 m-0 h-dvh max-h-none w-[min(19rem,86vw)] flex-col border-0 bg-ground p-0 " +
        "text-ink shadow-melayang backdrop:bg-ink/40 open:flex " +
        "bilah:flex bilah:w-66 bilah:border-r bilah:border-line bilah:shadow-none bilah:backdrop:bg-transparent"
      }
    >
      {children}
    </div>
  );
}
