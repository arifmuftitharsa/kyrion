"use client";

import type { ReactNode } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { menuAktif } from "@/lib/menu";

/** Harus berada di dalam Link: useLinkStatus membaca tautan pembungkusnya. */
function Penunggu() {
  const { pending } = useLinkStatus();
  return pending && <span aria-hidden="true" className="penunggu ml-auto text-ink-3" />;
}

/** Satu baris di panel menu; menandai halaman yang sedang terbuka dan yang sedang dimuat. */
export default function TautanPanel({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={menuAktif(href, usePathname()) ? "page" : undefined}
      className={
        "flex min-h-kontrol items-center gap-2.5 rounded-lg px-2 py-1 text-sm transition-colors hover:bg-fill-2 " +
        "aria-[current]:bg-fill-2 aria-[current]:font-medium [&>svg]:text-ink-2 aria-[current]:[&>svg]:text-ink " +
        "forced-colors:aria-[current]:outline-1 forced-colors:aria-[current]:-outline-offset-1"
      }
    >
      {children}
      <Penunggu />
    </Link>
  );
}
