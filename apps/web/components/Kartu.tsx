import type { ReactNode } from "react";

/** Kotak bergaris selebar formulir, untuk konfirmasi dan hasil pemeriksaan. */
export default function Kartu({ children }: { children: ReactNode }) {
  return (
    <div className="grid max-w-144 grid-cols-1 gap-4.5 rounded-kartu border border-line-2 p-6">{children}</div>
  );
}
