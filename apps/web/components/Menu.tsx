"use client";

import { useId, type ComponentProps, type CSSProperties, type MouseEvent, type ReactNode } from "react";

interface MenuProps extends Omit<ComponentProps<"button">, "children"> {
  /** Isi tombol pembuka; beri aria-label bila hanya ikon. */
  pemicu: ReactNode;
  kelasMenu?: string;
  children: ReactNode;
}

/** Menu popover: dibuka peramban tanpa JavaScript, tampilannya ada di kelas .menu (globals.css). */
export default function Menu({ pemicu, kelasMenu = "", children, ...tombol }: MenuProps) {
  const id = useId();
  const jangkar = `--${id}`;

  // Pindah halaman tidak memuat ulang layout, jadi menu ditutup begitu isinya dipilih.
  function saatDiklik(e: MouseEvent<HTMLDivElement>) {
    if ((e.target as Element).closest("a, button")) e.currentTarget.togglePopover?.(false);
  }

  return (
    <>
      <button type="button" {...tombol} popoverTarget={id} style={{ anchorName: jangkar } as CSSProperties}>
        {pemicu}
      </button>
      <div
        id={id}
        popover="auto"
        lang="en"
        onClick={saatDiklik}
        className={`menu ${kelasMenu}`}
        style={{ positionAnchor: jangkar } as CSSProperties}
      >
        {children}
      </div>
    </>
  );
}
